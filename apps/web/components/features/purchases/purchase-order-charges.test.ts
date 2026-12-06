import { describe, expect, test } from "bun:test";
import { purchaseCharges } from "./purchase-order-charges";

describe("purchaseCharges", () => {
  test("counts the delivery charge once when shippingCost holds the fees", () => {
    const charges = purchaseCharges({
      subtotal: "1000",
      discount: "50",
      taxAmount: "0",
      shippingCost: "120",
      deliveryFee: "100",
      shippingFee: "20",
      total: "1070",
    });
    expect(charges.deliveryCharge).toBe(120);
    expect(charges.otherCharge).toBe(0);
    expect(charges.percent.discount).toBe(" (5%)");
  });

  test("falls back to the fee columns and keeps the rest as other charge", () => {
    const charges = purchaseCharges({
      subtotal: 500,
      deliveryFee: 30,
      total: 560,
    });
    expect(charges.deliveryCharge).toBe(30);
    expect(charges.otherCharge).toBe(30);
    expect(charges.percent.discount).toBe("");
  });

  test("uses the supplier's stored charges and their percentages", () => {
    const charges = purchaseCharges({
      subtotal: "1000.00",
      discount: "100.00",
      taxAmount: "45.00",
      shippingCost: "20.00",
      otherCharge: "350.00",
      chargeRates: { discount: 10, vat: 5, delivery: 2 },
      total: "1315.00",
    });
    expect(charges.otherCharge).toBe(350);
    expect(charges.percent).toEqual({
      discount: " (10%)",
      vat: " (5%)",
      delivery: " (2%)",
      other: "",
    });
  });
});
