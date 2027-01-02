import assert from "node:assert/strict";
import test from "node:test";
import { orderPaymentLabel } from "./order-payment-label";

test("an order with no method is Pay later or cash paid now, by its plan", () => {
  assert.equal(orderPaymentLabel({ paymentPlan: "pay_later" }), "Pay later");
  assert.equal(orderPaymentLabel({ paymentPlan: "pay_now" }), "Cash");
});

test("checkout methods use the client's words", () => {
  assert.equal(orderPaymentLabel({ paymentMethod: "card" }), "Online pay");
  assert.equal(
    orderPaymentLabel({
      paymentMethod: "cash_on_delivery",
      paymentPlan: "pay_later",
    }),
    "Cash on delivery",
  );
});

test("the buyer's reference shows right beside the method", () => {
  assert.equal(
    orderPaymentLabel({ paymentMethod: "bank_transfer" }, "TX123"),
    "Bank - TX123",
  );
  assert.equal(orderPaymentLabel({ paymentMethod: "card" }, null), "Online pay");
});
