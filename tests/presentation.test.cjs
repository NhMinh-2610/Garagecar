const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

test("pending dialog submissions expose busy feedback and restore the original action after failure", async () => {
  const dom = new JSDOM(
    '<dialog open><form><input name="note" value="Giữ bản nháp"><p class="care-error"></p><button type="submit"><span>Lưu kết quả</span></button></form></dialog>',
    { runScripts: "outside-only" },
  );
  try {
    const w = dom.window;
    await new Promise((resolve) => w.addEventListener("load", resolve, { once: true }));
    w.Garage = {};
    w.eval(fs.readFileSync(path.resolve(__dirname, "../fe/shared/forms.js"), "utf8"));
    w.eval(fs.readFileSync(path.resolve(__dirname, "../fe/shared/presentation.js"), "utf8"));
    const dialog = w.document.querySelector("dialog"),
      button = dialog.querySelector("button"),
      label = button.firstElementChild;
    let rejectSave;
    w.Garage.bindDialogForm(
      dialog,
      () =>
        new Promise((resolve, reject) => {
          rejectSave = reject;
        }),
    );
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(button.getAttribute("aria-busy"), "true");
    assert.equal(button.disabled, true);
    assert.equal(button.firstElementChild, label);
    rejectSave(new Error("Không thể lưu, hãy thử lại."));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(button.hasAttribute("aria-busy"), false);
    assert.equal(button.disabled, false);
    assert.equal(button.firstElementChild, label);
    assert.equal(dialog.querySelector("input").value, "Giữ bản nháp");
    assert.match(dialog.querySelector(".care-error").textContent, /Không thể lưu/);
  } finally {
    dom.window.close();
  }
});

test("public navigation closes with Escape and returns keyboard focus to its toggle", async () => {
  const dom = new JSDOM(fs.readFileSync(path.resolve(__dirname, "../fe/index.html"), "utf8"), {
    url: "http://localhost/",
    runScripts: "outside-only",
  });
  try {
    const w = dom.window;
    await new Promise((resolve) => w.addEventListener("load", resolve, { once: true }));
    w.Garage = { request: async () => [] };
    w.eval(fs.readFileSync(path.resolve(__dirname, "../fe/script.js"), "utf8"));
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    await new Promise((resolve) => setTimeout(resolve, 10));
    const toggle = w.document.querySelector(".public-menu-toggle");
    toggle.click();
    w.document.querySelector(".public-nav a").focus();
    w.document.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    assert.equal(toggle.getAttribute("aria-expanded"), "false");
    assert.equal(w.document.querySelector(".public-nav").classList.contains("open"), false);
    assert.equal(w.document.activeElement, toggle);
  } finally {
    dom.window.close();
  }
});

test("record scroll regions have meaningful names and keep live row controls when lists refresh", async () => {
  const dom = new JSDOM(
    '<main><section><h1>Tiếp nhận</h1><div class="card"><h3>Xe tại garage</h3><div class="table-responsive"><table><tbody><tr><td><input value="Draft"><button>Open</button></td></tr></tbody></table></div></div></section></main>',
    { runScripts: "outside-only" },
  );
  try {
    const w = dom.window;
    const file = path.resolve(__dirname, "../fe/shared/presentation.js");
    if (fs.existsSync(file)) w.eval(fs.readFileSync(file, "utf8"));
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    const region = w.document.querySelector(".table-responsive");
    const input = region.querySelector("input"),
      button = region.querySelector("button");
    let clicks = 0;
    button.onclick = () => clicks++;
    input.value = "Unsent work";
    assert.equal(region.tabIndex, 0);
    assert.equal(region.getAttribute("role"), "region");
    assert.match(region.getAttribute("aria-label"), /Xe tại garage/);
    const added = w.document.createElement("div");
    added.className = "card";
    added.innerHTML =
      '<h3>Phiếu sửa</h3><div class="table-responsive"><table><tr><td>RP-12</td></tr></table></div>';
    w.document.querySelector("section").append(added);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(added.querySelector("[role=region]").tabIndex, 0);
    assert.match(added.querySelector("[role=region]").getAttribute("aria-label"), /Phiếu sửa/);
    assert.equal(region.querySelector("input"), input);
    assert.equal(input.value, "Unsent work");
    button.click();
    assert.equal(clicks, 1);
  } finally {
    dom.window.close();
  }
});
