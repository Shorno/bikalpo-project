import { describe, expect, test } from "bun:test";
import { assertCheckoutPaymentSelectionAllowed } from "./checkout-domain";
import {
  checkoutPaymentMethodSchema,
  checkoutPaymentProvider,
  orderPaymentMethod,
} from "./checkout-payment";

describe("checkout payment", () => {
  test("cash paid now is allowed, and kept as an empty method on the order", () => {
    const method = checkoutPaymentMethodSchema.parse("cash");
    expect(() =>
      assertCheckoutPaymentSelectionAllowed({
        paymentMethod: method,
        paymentPlan: "pay_now",
      }),
    ).not.toThrow();
    expect(orderPaymentMethod(method)).toBeNull();
    expect(checkoutPaymentProvider("cash")).toBe("store_cash");
  });

  test("Pay later has no method and COD stays unpaid", () => {
    expect(checkoutPaymentMethodSchema.parse(null)).toBeNull();
    expect(() =>
      assertCheckoutPaymentSelectionAllowed({
        paymentMethod: "cash_on_delivery",
        paymentPlan: "pay_now",
      }),
    ).toThrow();
    expect(orderPaymentMethod("bank_transfer")).toBe("bank_transfer");
  });
});
