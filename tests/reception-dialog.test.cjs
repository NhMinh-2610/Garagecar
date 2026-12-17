const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

test("vehicle intake uses a native modal, retains failed drafts and closes after saving", async () => {
  const root = path.resolve(__dirname, "..");
  const dom = new JSDOM(fs.readFileSync(path.join(root, "fe/admin/index.html"), "utf8"), {
    url: "http://localhost/admin",
    runScripts: "outside-only",
  });
  try {
    const w = dom.window;
    await new Promise((resolve) => w.addEventListener("load", resolve, { once: true }));
    const document = w.document;
    const modal = document.getElementById("receptionModal");
    assert.ok(
      modal instanceof w.HTMLDialogElement,
      "intake must use native modal focus management",
    );
    assert.equal(
      modal.style.display,
      "",
      "inline display must not override native open/closed state",
    );
    // jsdom lacks the browser's modal methods; actual Tab/Escape behavior is checked in the UI.
    modal.showModal = function () {
      this.open = true;
    };
    modal.close = function () {
      this.open = false;
      this.dispatchEvent(new w.Event("close"));
    };
    let failSave = true;
    const saved = [];
    const messages = [];
    w.showToast = (message) => messages.push(message);
    w.Garage = {
      whenAllowed: async () => true,
      escape: (value) => String(value ?? ""),
      refreshGuard: () => () => true,
      subscribe: () => {},
      request: async (url, options = {}) => {
        if (url === "/auth/users") return [];
        if (url === "/settings/brands") return [{ name: "Toyota" }];
        if (url === "/maintenance/catalog") return { brands: [] };
        if (url === "/vehicles" && options.method === "POST") {
          if (failSave) throw new Error("Không thể lưu xe");
          saved.push(options.body);
          return { id: 99, ...options.body };
        }
        return [];
      },
    };
    w.eval(fs.readFileSync(path.join(root, "fe/shared/forms.js"), "utf8"));
    w.eval(fs.readFileSync(path.join(root, "fe/admin/js/reception.js"), "utf8"));
    document.dispatchEvent(new w.Event("DOMContentLoaded"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    const opener = document.getElementById("btnNewReception");
    await opener.onclick();
    assert.equal(modal.open, true);
    document.getElementById("closeReceptionModal").click();
    assert.equal(modal.open, false, "close button must close the native dialog");
    await opener.onclick();
    const form = document.getElementById("receptionForm");
    form.elements.customerName.value = "Khách thử";
    form.elements.phone.value = "0900000999";
    form.elements.licensePlate.value = "30A-987.65";
    form.elements.carBrand.value = "Toyota";
    const submit = () => form.onsubmit({ preventDefault() {}, target: form });
    await submit();
    assert.equal(modal.open, true, "failed save must retain the open dialog");
    assert.equal(form.elements.customerName.value, "Khách thử");
    const error = modal.querySelector('[role="alert"]');
    assert.equal(error?.textContent, "Không thể lưu xe", "save errors must be inside the modal");
    assert.equal(error.hidden, false);
    assert.equal(document.activeElement, error, "keyboard users must reach the save error");
    failSave = false;
    await submit();
    assert.equal(modal.open, false, "successful save must close the native dialog");
    assert.equal(saved.length, 1);
    assert.equal(saved[0].licensePlate, "30A98765");
    assert.ok(messages.includes("Đã lưu thông tin xe."));
    await opener.onclick();
    assert.equal(error.textContent, "");
    assert.equal(error.hidden, true, "a new intake must not retain the previous error");
  } finally {
    dom.window.close();
  }
});
