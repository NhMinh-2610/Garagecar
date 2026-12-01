const { test } = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const fs = require("node:fs");
const path = require("node:path");

test("license plates share a display format and keep canonical storage keys", () => {
  const dom = new JSDOM("<input>", { runScripts: "outside-only" });
  const w = dom.window;
  w.Garage = {};
  w.eval(fs.readFileSync(path.join(__dirname, "../fe/shared/forms.js"), "utf8"));
  try {
    for (const input of ["30a12345", "30A-123.45", " 30a 12345 "]) {
      assert.equal(w.Garage.formatLicensePlate(input), "30A-123.45");
      assert.equal(w.Garage.normalizeLicensePlate(input), "30A12345");
    }
    assert.equal(w.Garage.formatLicensePlate("29b1234"), "29B-1234");
    assert.equal(w.Garage.formatLicensePlate("DEMOVF8"), "DEMOVF8");
    assert.equal(w.Garage.formatLicensePlate(null), "");
    assert.equal(w.Garage.matchesLicensePlate("30A12345", "30a-123.45"), true);
    assert.equal(w.Garage.matchesLicensePlate("30A12345", "30B"), false);
    assert.equal(w.Garage.matchesLicensePlate("30A12345", "..."), false);
    const input = w.document.querySelector("input");
    w.Garage.bindLicensePlateInput(input);
    input.value = "30a12345";
    input.dispatchEvent(new w.Event("blur"));
    assert.equal(input.value, "30A-123.45");
    assert.equal(w.Garage.normalizeLicensePlate(input.value), "30A12345");
  } finally {
    dom.window.close();
  }
});
