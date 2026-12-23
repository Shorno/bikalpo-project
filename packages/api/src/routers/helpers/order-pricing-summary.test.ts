import assert from "node:assert/strict";
import test from "node:test";
import { buildOrderPricingSummary } from "./order-pricing-summary";

const orderData = {
  orderSource: "estimate",
  subtotal: "6170.00",
  discount: "200.00",
  shippingCost: "0",
  taxAmount: "0.00",
  otherCharge: "0.00",
  chargeRates: null,
};

test("a Taka discount from an estimate stays that Taka", () => {
  const summary = buildOrderPricingSummary({
    orderData,
    approvedSubtotal: 6170,
    sourceEstimate: { discountPercent: "3.24", discountType: "amount" },
  });
  assert.equal(summary.discountAmount, "200.00");
  assert.equal(summary.finalTotal, "5970.00");
  assert.deepEqual(summary.chargeEntries.discount, {
    mode: "amount",
    value: 200,
  });
});

test("a % discount from an estimate follows the approved quantities", () => {
  const summary = buildOrderPricingSummary({
    orderData: { ...orderData, discount: "308.50" },
    approvedSubtotal: 3085,
    sourceEstimate: { discountPercent: "5.00", discountType: "percent" },
  });
  assert.equal(summary.discountAmount, "154.25");
});
