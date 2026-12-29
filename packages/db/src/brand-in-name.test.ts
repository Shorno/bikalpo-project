import assert from "node:assert/strict";
import test from "node:test";
import { brandInNameMessage, findBrandInName } from "./brand-in-name";

const BRANDS = [
  "ACI", "PRAN", "Fresh", "Bashundhara", "Omera", "Beximco", "TotalGaz",
  "Jamuna", "BM", "RFL", "IGT", "Gazi", "Walton", "LAUGFS",
];

test("finds a brand, also misspelled or split, and what is left", () => {
  for (const [name, brand, rest] of [
    ["Bashundhara LPG Cylinder", "Bashundhara", "LPG Cylinder"],
    ["Bashundara LPG Cylinder", "Bashundhara", "LPG Cylinder"],
    ["Bosundhara LPG Gas", "Bashundhara", "LPG Gas"],
    ["LPG Cylinder Bashundhara", "Bashundhara", "LPG Cylinder"],
    ["LPG Cylinder (Omera)", "Omera", "LPG Cylinder ()"],
    ["Total Gaz LPG Cylinder", "TotalGaz", "LPG Cylinder"],
    ["Totalgas LPG Cylinder", "TotalGaz", "LPG Cylinder"],
    ["Beximko LPG Cylinder", "Beximco", "LPG Cylinder"],
    ["Pran-Mango Juice", "PRAN", "Mango Juice"],
    ["BM LPG Cylinder", "BM", "LPG Cylinder"],
    ["Fresh Milk", "Fresh", "Milk"],
    ["Walton", "Walton", ""],
  ] as const) {
    const found = findBrandInName(name, BRANDS);
    assert.equal(found?.brand, brand, name);
    if (!name.includes("(")) assert.equal(found?.rest, rest, name);
  }
});

test("leaves ordinary product names alone", () => {
  for (const name of [
    "LPG Cylinder", "Composite LPG Cylinder", "Gas Regulator", "Gas Hose Pipe",
    "Hose Clamp", "Double Burner Stove", "Miniket Rice", "Soybean Oil",
    "Frozen Prawn", "Mango Juice", "Security Camera", "Total Station",
    "T-Shirt", "Walnut", "Omega 3 Capsule", "BMW Gas", "",
  ]) {
    assert.equal(findBrandInName(name, BRANDS), null, name);
  }
});

test("prefers the brand that is spelled the same", () => {
  assert.equal(
    findBrandInName("Jamuna Gas", ["Jamana", "Jamuna"])?.brand,
    "Jamuna",
  );
});

test("the message says whether the spelling differs", () => {
  assert.match(
    brandInNameMessage(findBrandInName("Bashundara LPG", BRANDS)!),
    /looks like the brand Bashundhara/,
  );
  assert.match(
    brandInNameMessage(findBrandInName("Fresh Milk", BRANDS)!),
    /“Fresh” is a brand/,
  );
});
