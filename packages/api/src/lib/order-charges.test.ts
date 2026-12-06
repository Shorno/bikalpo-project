import { describe, expect, test } from "bun:test";
import {
  computeOrderCharges,
  orderChargeRateLabel,
} from "./order-charges";

const amount = (value: number) => ({ mode: "amount" as const, value });
const percent = (value: number) => ({ mode: "percent" as const, value });

describe("computeOrderCharges", () => {
  test("matches the client's example: 5% discount, fixed delivery and other", () => {
    const charges = computeOrderCharges(69_000, {
      discount: percent(5),
      vat: amount(0),
      delivery: amount(800),
      other: amount(350),
    });
    expect(charges.discount).toBe(3_450);
    expect(charges.total).toBe(66_700);
    expect(charges.rates).toEqual({ discount: 5 });
  });

  test("VAT % applies after the discount", () => {
    const charges = computeOrderCharges(1_000, {
      discount: percent(10),
      vat: percent(5),
      delivery: percent(2),
      other: amount(0),
    });
    expect(charges.discount).toBe(100);
    expect(charges.vat).toBe(45);
    expect(charges.delivery).toBe(20);
    expect(charges.total).toBe(965);
    expect(charges.rates).toEqual({ discount: 10, vat: 5, delivery: 2 });
  });

  test("clamps bad input: negatives, over 100% and a discount above the subtotal", () => {
    const charges = computeOrderCharges(500, {
      discount: amount(900),
      vat: percent(250),
      delivery: amount(-40),
      other: amount(Number.NaN),
    });
    expect(charges.discount).toBe(500);
    expect(charges.vat).toBe(0);
    expect(charges.delivery).toBe(0);
    expect(charges.other).toBe(0);
    expect(charges.total).toBe(0);
  });
});

test("orderChargeRateLabel", () => {
  expect(orderChargeRateLabel(5)).toBe("5%");
  expect(orderChargeRateLabel(7.5)).toBe("7.5%");
  expect(orderChargeRateLabel(undefined)).toBe("");
});
