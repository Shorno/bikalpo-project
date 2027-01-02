import assert from "node:assert/strict";
import test from "node:test";
import { customerTotals, draftTotals } from "./seller-offer";

const lines = [{ quantity: 2, retailerPrice: 4000, referencePrice: 3600 }];
const draft = {
  discountType: "fixed" as const,
  discountValue: "",
  deliveryCharge: "",
  otherCharge: "",
};

test("the seller's total starts from the store price, the customer's from the platform's", () => {
  assert.equal(draftTotals(lines, draft).totals.finalTotal, 8000);
  assert.equal(customerTotals(lines).finalTotal, 7200);
});

test("every typed amount changes the seller's total", () => {
  const { totals, problem } = draftTotals(lines, {
    discountType: "percentage",
    discountValue: "10",
    deliveryCharge: "60",
    otherCharge: "20",
  });
  assert.equal(problem, null);
  assert.equal(totals.discountAmount, 800);
  assert.equal(totals.finalTotal, 7280);
});

test("a wrong amount is explained and never sent", () => {
  const { problem } = draftTotals(lines, { ...draft, discountValue: "9000" });
  assert.match(problem ?? "", /subtotal/i);
});
