import { describe, expect, test } from "bun:test";

import {
  deliveryFeeForApproved,
  sumProductDeliveryCost,
} from "./product-delivery-cost-rule";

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

describe("deliveryFeeForApproved", () => {
  const cylinder = { cost: 50, method: "per_unit" };

  test("half the cylinders cost half the delivery", () => {
    expect(
      deliveryFeeForApproved(500, [
        { ...cylinder, quantity: 10, approvedQty: 5 },
      ]),
    ).toBe(250);
  });

  test("only the changed product's delivery moves", () => {
    expect(
      deliveryFeeForApproved(130, [
        { ...cylinder, quantity: 2, approvedQty: 0 },
        { cost: 10, method: "per_unit", quantity: 3, approvedQty: 3 },
      ]),
    ).toBe(30);
  });

  test("keeps the price the buyer ordered at when the product's changed", () => {
    expect(
      deliveryFeeForApproved(400, [
        { ...cylinder, quantity: 10, approvedQty: 5 },
      ]),
    ).toBe(200);
  });

  test("a one-off charge stays while any of it is delivered", () => {
    expect(
      deliveryFeeForApproved(80, [
        { cost: 80, method: "fixed_per_order", quantity: 4, approvedQty: 1 },
      ]),
    ).toBe(80);
  });

  test("a fee that did not come from the products stays", () => {
    expect(
      deliveryFeeForApproved(90, [{ cost: null, quantity: 4, approvedQty: 1 }]),
    ).toBe(90);
  });

  test("pickup stays free, and unchanged quantities keep the fee", () => {
    expect(
      deliveryFeeForApproved(0, [{ ...cylinder, quantity: 4, approvedQty: 1 }]),
    ).toBe(0);
    expect(
      deliveryFeeForApproved(123, [
        { ...cylinder, quantity: 4, approvedQty: 4 },
      ]),
    ).toBe(123);
  });
});
