import { describe, expect, test } from "bun:test";

import { sumProductDeliveryCost } from "./product-delivery-cost-rule";

describe("sumProductDeliveryCost", () => {
  test("adds cost per unit times quantity, as the client described", () => {
    expect(
      sumProductDeliveryCost([
        { quantity: 2, cost: 10, method: "per_unit" },
        { quantity: 1, cost: 10, method: "per_unit" },
      ]),
    ).toBe(30);
  });

  test("free and unset products add nothing", () => {
    expect(
      sumProductDeliveryCost([
        { quantity: 5, cost: 100, method: "free" },
        { quantity: 5, cost: null, method: "per_unit" },
        { quantity: 1, cost: null, method: null },
      ]),
    ).toBe(0);
  });

  test("per KG counts the variant's weight, or units when it has none", () => {
    expect(
      sumProductDeliveryCost([
        { quantity: 2, cost: 5, method: "per_kg", weightKg: 12 },
        { quantity: 3, cost: 5, method: "per_kg", weightKg: 0 },
      ]),
    ).toBe(135);
  });

  test("a per-order charge is added once, the highest one", () => {
    expect(
      sumProductDeliveryCost([
        { quantity: 4, cost: 80, method: "fixed_per_order" },
        { quantity: 9, cost: 60, method: "area_based" },
        { quantity: 2, cost: 45.5, method: "per_unit" },
      ]),
    ).toBe(171);
  });

  test("an older product without a method follows its unit", () => {
    expect(
      sumProductDeliveryCost([{ quantity: 2, cost: 50, unit: "cylinder" }]),
    ).toBe(100);
  });
});
