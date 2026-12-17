/* Run against real frontend files with isolated API fixtures; never touches a database.
 * PLAYWRIGHT_MODULE may point to an existing Playwright installation. */
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const assert = require("node:assert/strict");
const { dataFor, userFor } = require("../tests/fixtures/redesign.cjs");
const playwright = require(
  process.env.PLAYWRIGHT_MODULE ||
    path.join(
      os.homedir(),
      ".cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
    ),
);
const root = path.resolve(__dirname, "..");
const outputRoot = path.resolve(root, process.env.GARAGE_QA_OUTPUT || "outputs/redesign");
if (!outputRoot.startsWith(root + path.sep))
  throw new Error("QA output must stay inside the project");
const quick = process.argv.includes("--quick");
const extra = process.argv.includes("--extra");
const chartsOnly = process.argv.includes("--charts");
const publicOnly = process.argv.includes("--public");
const output = path.join(
  outputRoot,
  extra ? "interaction-screenshots" : quick ? "preview" : "screenshots",
);
fs.mkdirSync(output, { recursive: true });
const routes = {
  "/": "index.html",
  "/home": "index.html",
  "/login": "login/index.html",
  ...Object.fromEntries(
    ["admin", "advisor", "accountant", "mechanic", "customer", "staff"].map((role) => [
      `/${role}`,
      `${role}/index.html`,
    ]),
  ),
};
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  if (/^\/(?:static\/)?hr(?:\/index.html|\/)?$/.test(pathname)) {
    res.writeHead(307, { Location: "/admin" });
    res.end();
    return;
  }
  if (routes[pathname]) {
    res.writeHead(307, {
      Location:
        "/static/" +
        routes[pathname] +
        (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : ""),
    });
    res.end();
    return;
  }
  const file = path.resolve(root, "fe", pathname.replace(/^\/static\//, ""));
  if (
    !file.startsWith(path.join(root, "fe") + path.sep) ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  ) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
const report = {
  mode: "Isolated API fixtures; actual frontend HTML/CSS/JavaScript; no live backend or database writes",
  widths: quick ? [1440, 375] : [1440, 1024, 768, 375],
  screens: [],
  interactions: [],
  errors: [],
  fixtureErrors: [],
  requests: [],
};
let browser;
async function snapshot(page, label, width) {
  assert.equal(
    await page.locator(".workspace-identity").count(),
    0,
    "The redundant sidebar role card must be removed",
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  const layout = await page.evaluate(() => ({
    viewport: innerWidth,
    document: document.documentElement.scrollWidth,
    overflowing: [...document.querySelectorAll("body *")]
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        return (
          rect.width &&
          rect.right > innerWidth + 2 &&
          getComputedStyle(node).position !== "fixed" &&
          !node.closest(
            ".table-responsive,.table-container,.workflow-steps,.tabs,.care-tabs,.operations-tabs,.workspace-subnav-links,#sidebar",
          )
        );
      })
      .slice(0, 12)
      .map((node) => `${node.tagName}.${node.className}`),
  }));
  await page.screenshot({
    path: path.join(output, `${label}-${width}.png`),
    fullPage: true,
    animations: "disabled",
  });
  report.screens.push({ label, width, ...layout });
  if (layout.document > width + 2)
    report.errors.push(`${label}@${width}: document overflow ${layout.document}`);
}
async function contextFor(role, width) {
  const context = await browser.newContext({
    viewport: { width, height: 1000 },
    deviceScaleFactor: 1,
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  if (role)
    await context.addInitScript((user) => {
      localStorage.setItem("token", "isolated-visual-fixture");
      localStorage.setItem("user", JSON.stringify(user));
    }, userFor(role));
  await context.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    let body;
    try {
      body = req.postDataJSON() || {};
    } catch {
      body = {};
    }
    report.requests.push({ role, path: url.pathname, method });
    if (!role && url.pathname === "/api/auth/me" && !req.headers().authorization) {
      await route.fulfill({
        status: 401,
        json: { success: false, message: "Phiên đăng nhập hết hạn" },
      });
      return;
    }
    try {
      await route.fulfill({
        json: { success: true, data: dataFor(url, role || "customer", method, body) },
      });
    } catch (error) {
      report.fixtureErrors.push(error.message);
      await route.fulfill({ status: 501, json: { success: false, message: error.message } });
    }
  });
  const page = await context.newPage();
  page.on("pageerror", (error) =>
    report.errors.push(`${role || "public"}@${width}: ${error.message}`),
  );
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (!role && message.text().includes("status of 401")) {
      report.interactions.push(`Expected 401 from unauthenticated staff redirect @${width}`);
      return;
    }
    report.errors.push(`${role || "public"}@${width} console: ${message.text()}`);
  });
  page.on("dialog", (dialog) => dialog.dismiss());
  return { context, page };
}
async function settle(page) {
  await page.waitForLoadState("load");
  await page.evaluate(() =>
    Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 2500))]),
  );
  await page.waitForTimeout(180);
}
async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await playwright.chromium.launch({ channel: "chrome", headless: true });
  if (publicOnly) {
    for (const width of report.widths) {
      const { context, page } = await contextFor(null, width);
      await page.goto(origin + "/");
      await settle(page);
      await snapshot(page, "public", width);
      report.interactions.push(`Public service/booking layout refinement @${width}`);
      await context.close();
    }
    return;
  }
  if (chartsOnly) return chartChecks(origin);
  if (extra) return extendedChecks(origin);
  for (const width of report.widths) {
    const { context, page } = await contextFor(null, width);
    for (const [label, url] of [
      ["public", "/"],
      ["login", "/login"],
      ["register", "/login?mode=register"],
      ["offline", "/static/offline.html"],
      ["maintenance-reference", "/static/demo/maintenance.html"],
    ]) {
      await page.goto(origin + url);
      await settle(page);
      await snapshot(page, label, width);
      if (label === "register") {
        assert.equal(await page.locator("#registerForm").isVisible(), true);
        await page.locator('[data-password="registerPassword"]').click();
        assert.equal(await page.locator("#registerPassword").getAttribute("type"), "text");
        report.interactions.push(`Registration query mode and password toggle @${width}`);
      }
      if (label === "public" && width < 901) {
        await page.locator(".public-menu-toggle").click();
        assert.equal(await page.locator(".public-nav").isVisible(), true);
        await page.locator('.public-nav a[href="#services"]').click();
        assert.equal(await page.locator(".public-nav").isVisible(), false);
        report.interactions.push(`Public mobile menu @${width}`);
      }
    }
    await page.goto(origin + "/staff");
    await page.waitForURL("**/login/index.html*");
    report.interactions.push(`Legacy staff route redirects to login @${width}`);
    await context.close();
    for (const role of quick
      ? ["admin", "customer"]
      : ["admin", "advisor", "accountant", "mechanic", "customer"]) {
      const { context, page } = await contextFor(role, width);
      await page.goto(origin + "/" + role);
      await settle(page);
      await page.waitForFunction(
        () =>
          window.Garage?.workspace?.active &&
          document.querySelectorAll("[data-workspace-panel]").length > 3,
      );
      await page.waitForTimeout(300);
      const targets = await page
        .locator("#sidebar .nav-item:not([hidden]):not(:disabled)")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.target));
      for (const target of targets) {
        if (
          quick &&
          ![
            "dashboard-section",
            "service-section",
            "reception-section",
            "finance-section",
            "vehicles-section",
            "messages-section",
          ].includes(target)
        )
          continue;
        assert.equal(await page.evaluate((target) => Garage.navigate(target), target), true);
        await page.waitForTimeout(100);
        await snapshot(page, `${role}-${target}`, width);
        const section = page.locator(`#${target}`);
        assert.equal(await section.isVisible(), true);
        if (!quick) {
          const tabs = section.locator(
            ".tab-btn[data-tab],.care-tabs [role=tab],.operations-tabs [role=tab]",
          );
          const count = await tabs.count();
          for (let i = 0; i < count; i++) {
            if (!(await tabs.nth(i).isVisible())) continue;
            await tabs.nth(i).click();
            await page.waitForTimeout(120);
            await snapshot(page, `${role}-${target}-tab-${i + 1}`, width);
            report.interactions.push(`${role}/${target} tab ${i + 1} @${width}`);
          }
        }
      }
      if (width <= 900) {
        await page.locator(".toggle-sidebar").click();
        assert.equal(await page.locator("#sidebar").getAttribute("aria-hidden"), "false");
        await snapshot(page, `${role}-mobile-navigation`, width);
        await page.keyboard.press("Escape");
        assert.equal(await page.locator(".toggle-sidebar").getAttribute("aria-expanded"), "false");
        assert.equal(
          await page.locator(".toggle-sidebar").evaluate((node) => node === document.activeElement),
          true,
        );
        report.interactions.push(`${role}: mobile drawer, Escape, focus return @${width}`);
      }
      await page.locator("#myAccountButton").click();
      await page.locator(".account-dialog[open]").waitFor();
      await snapshot(page, `${role}-account-dialog`, width);
      await page.keyboard.press("Escape");
      report.interactions.push(`${role}: account details/password dialog @${width}`);
      if (!quick && ["admin", "accountant"].includes(role)) {
        await page.evaluate(() => Garage.navigate("finance-section"));
        await page.locator("#paymentSelect").selectOption("3");
        assert.match(await page.locator(".invoice-details").innerText(), /Nguyễn|Trần|Lê/);
        await snapshot(page, `${role}-payment-preview`, width);
        report.interactions.push(
          `${role}: selects completed ticket and renders actual preview @${width}`,
        );
      }
      if (!quick && ["admin", "advisor", "customer"].includes(role)) {
        await page.evaluate(() => Garage.navigate("messages-section"));
        await page.locator('[data-thread="10"]').click();
        await page.locator("#supportConversation").waitFor({ state: "visible" });
        await page.locator("#supportInput").fill("Bản nháp được giữ khi chuyển màn hình.");
        await page.evaluate(() => Garage.navigate("dashboard-section"));
        await page.evaluate(() => Garage.navigate("messages-section"));
        assert.equal(
          await page.locator("#supportInput").inputValue(),
          "Bản nháp được giữ khi chuyển màn hình.",
        );
        await snapshot(page, `${role}-message-thread`, width);
        report.interactions.push(`${role}: conversation and retained draft @${width}`);
      }
      if (!quick && role === "admin") {
        await page.evaluate(() => Garage.navigate("inventory-section"));
        await page.locator('[data-tab="inv-import"]').click();
        await page.locator("#btnNewStockImport").click();
        await page.locator("#stockImportDialog[open]").waitFor();
        await snapshot(page, "admin-stock-import", width);
        await page.keyboard.press("Escape");
        report.interactions.push(`Admin stock import dialog @${width}`);
      }
      console.log(`${role} @${width}: ${targets.length} available sections inspected`);
      await context.close();
    }
  }
}
async function chartChecks(origin) {
  for (const width of report.widths) {
    const { context, page } = await contextFor("admin", width);
    await page.goto(origin + "/admin");
    await settle(page);
    await page.waitForFunction(() => window.Garage?.workspace?.active);
    await page.evaluate(() => Garage.navigate("report-section"));
    await page.waitForFunction(
      () => window.Chart?.getChart(document.getElementById("revenueChart"))?.width > 0,
    );
    const chart = await page.evaluate(() => {
      const chart = Chart.getChart(document.getElementById("revenueChart"));
      return {
        animation: chart.options.animation,
        values: chart.data.datasets[0].data,
        zero: chart.scales.y.getPixelForValue(0),
        bases: chart.getDatasetMeta(0).data.map((bar) => bar.base),
      };
    });
    assert.equal(
      chart.animation,
      false,
      "Operational charts must render their final values without entrance animation",
    );
    assert.deepEqual(chart.values, [7500000, 3250000, 1750000]);
    for (const base of chart.bases)
      assert.ok(
        Math.abs(base - chart.zero) < 1,
        `Bar baseline ${base} differs from zero ${chart.zero}`,
      );
    await snapshot(page, "admin-report-section", width);
    report.interactions.push(
      `Real Chart.js: final values, zero baseline, reduced motion and responsive layout @${width}`,
    );
    await context.close();
  }
}
async function extendedChecks(origin) {
  report.widths = [320, 375, 768, 1440];
  {
    const { context, page } = await contextFor(null, 375);
    await page.goto(origin + "/");
    await settle(page);
    let releaseBooking;
    const bookingGate = new Promise((resolve) => {
      releaseBooking = resolve;
    });
    await page.route("**/api/bookings", async (route) => {
      await bookingGate;
      await route.fulfill({ json: { success: true, data: { id: 42 } } });
    });
    await page.locator(".public-menu-toggle").click();
    await page.locator('.public-nav a[href="#services"]').focus();
    await page.keyboard.press("Escape");
    assert.equal(
      await page.locator(".public-menu-toggle").evaluate((node) => node === document.activeElement),
      true,
    );
    assert.equal(await page.locator(".public-menu-toggle").getAttribute("aria-expanded"), "false");
    await page.locator('[data-service="maintenance"]').click();
    assert.equal(await page.locator("#bookingService").inputValue(), "maintenance");
    await page.locator("#bookingName").fill("Khách kiểm thử giao diện");
    await page.locator("#bookingPhone").fill("0901234567");
    await page
      .locator("#preferredDate")
      .fill(await page.locator("#preferredDate").getAttribute("min"));
    await page.locator("#bookingNote").fill("Kiểm tra phanh trước chuyến đi.");
    const bookingRequest = page.waitForRequest(
      (req) => req.url().endsWith("/api/bookings") && req.method() === "POST",
    );
    await page.locator('#bookingForm [type="submit"]').click();
    assert.equal(
      await page.locator('#bookingForm [type="submit"]').getAttribute("aria-busy"),
      "true",
    );
    await snapshot(page, "public-booking-pending", 375);
    releaseBooking();
    const body = (await bookingRequest).postDataJSON();
    assert.equal(body.service, "maintenance");
    assert.equal(body.customerName, "Khách kiểm thử giao diện");
    await page.waitForFunction(() =>
      document.getElementById("bookingResult").textContent.includes("#42"),
    );
    await snapshot(page, "public-booking-confirmation", 375);
    assert.equal(
      await page.locator('#bookingForm [type="submit"]').getAttribute("aria-busy"),
      null,
    );
    report.interactions.push(
      "Public: Escape/focus, service selection, booking payload and returned reference #42",
    );
    await page.goto(origin + "/login");
    await settle(page);
    await page.locator("#loginEmail").fill("customer@example.test");
    await page.locator("#loginPassword").fill("Fixture123456!");
    await page.locator('#loginForm [type="submit"]').click();
    await page.waitForURL("**/customer/index.html");
    await page.waitForFunction(() => window.Garage?.workspace?.active);
    assert.equal(
      await page.evaluate(() => JSON.parse(localStorage.getItem("user")).role),
      "customer",
    );
    await snapshot(page, "login-customer-redirect", 375);
    report.interactions.push(
      "Login: real form submit, session storage and customer portal redirect (fixture response)",
    );
    await context.close();
  }
  for (const width of [320, 375, 768, 1440]) {
    const { context, page } = await contextFor("admin", width);
    await page.goto(origin + "/admin");
    await settle(page);
    await page.waitForFunction(() => window.Garage?.workspace?.active);
    await page.evaluate(() => Garage.navigate("inventory-section"));
    const first = await page.locator("#inventoryTable tbody tr:not([hidden])").first().innerText();
    await page.locator("#inv-import .record-pager .btn").last().click();
    assert.notEqual(
      await page.locator("#inventoryTable tbody tr:not([hidden])").first().innerText(),
      first,
    );
    await snapshot(page, "admin-stock-next-page", width);
    report.interactions.push(`Inventory pagination retains live rows @${width}`);
    await page.evaluate(() => Garage.navigate("service-section"));
    await page.locator('[data-service="quote"][data-id="1"]').first().click();
    await page.locator(".workflow-dialog[open]").waitFor();
    await snapshot(page, "admin-quote-composer", width);
    assert.equal(await page.locator(".workflow-dialog form").count(), 1);
    await page.keyboard.press("Escape");
    await page.evaluate(() => Garage.navigate("maintenance-section"));
    if (width <= 375) {
      for (const id of ["careVehicle", "careSearch", "careBrand", "careModel"]) {
        const size = await page
          .locator(`#${id}`)
          .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
        assert.ok(size >= 16, `${id} font ${size}px would trigger mobile input zoom`);
      }
      report.interactions.push(`Maintenance controls retain 16px text @${width}`);
    }
    await snapshot(page, "admin-maintenance-narrow-boundary", width);
    if (width === 768) {
      await page.setViewportSize({ width: 768, height: 375 });
      await snapshot(page, "admin-landscape", 768);
      await page.locator(".toggle-sidebar").click();
      await snapshot(page, "admin-landscape-navigation", 768);
      await page.keyboard.press("Escape");
      report.interactions.push("Landscape navigation and content at 768×375");
    }
    if (width === 1440) {
      await page.evaluate(() => Garage.navigate("inventory-section"));
      await page.keyboard.press("Tab");
      await page.locator("#inventorySearch").focus();
      const focus = await page.locator("#inventorySearch").evaluate((node) => ({
        visible: node.matches(":focus-visible"),
        width: parseFloat(getComputedStyle(node).outlineWidth),
        style: getComputedStyle(node).outlineStyle,
        color: getComputedStyle(node).outlineColor,
      }));
      assert.equal(focus.visible, true);
      assert.ok(focus.width >= 2);
      assert.equal(focus.style, "solid");
      assert.equal(focus.color, "rgb(36, 87, 214)");
      await snapshot(page, "admin-input-keyboard-focus", width);
      report.interactions.push("Keyboard input focus uses an actual solid high-contrast outline");
      report.contrast = await page.evaluate(() => {
        const styles = getComputedStyle(document.documentElement);
        const value = (name) => styles.getPropertyValue(name).trim();
        const luminance = (hex) => {
          const rgb = hex
            .replace("#", "")
            .match(/../g)
            .map((x) => parseInt(x, 16) / 255)
            .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
          return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
        };
        return [
          ["Body", "--color-ink", "--color-surface"],
          ["Secondary text", "--color-muted", "--color-surface"],
          ["Primary button", "--color-surface", "--color-brand"],
          ["Navigation", "--color-nav-muted", "--color-navy"],
          ["Success", "--color-success", "--color-success-soft"],
          ["Warning", "--color-warning", "--color-warning-soft"],
          ["Danger", "--color-danger", "--color-danger-soft"],
          ["Control boundary", "--color-border-strong", "--color-surface", 3],
          ["Control boundary on canvas", "--color-border-strong", "--color-canvas", 3],
          ["Keyboard focus", "--color-focus", "--color-surface", 3],
        ].map(([name, fg, bg, minimum = 4.5]) => {
          const a = luminance(value(fg)),
            b = luminance(value(bg));
          return { name, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), minimum };
        });
      });
      for (const pair of report.contrast)
        assert.ok(pair.ratio >= pair.minimum, `${pair.name}: contrast ${pair.ratio}`);
      report.interactions.push(
        "Seven text pairs meet 4.5:1 and three control/focus pairs meet 3:1",
      );
    }
    await context.close();
  }
}
main()
  .catch((error) => {
    report.errors.push(error.stack);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
    fs.writeFileSync(
      path.join(
        outputRoot,
        publicOnly
          ? "public-qa.json"
          : chartsOnly
            ? "chart-qa.json"
            : extra
              ? "interaction-qa.json"
              : quick
                ? "preview-qa.json"
                : "visual-qa.json",
      ),
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify(
        {
          screenshots: report.screens.length,
          interactions: report.interactions.length,
          errors: report.errors,
          fixtureErrors: [...new Set(report.fixtureErrors)],
        },
        null,
        2,
      ),
    );
    if (report.errors.length || report.fixtureErrors.length) process.exitCode = 1;
  });
