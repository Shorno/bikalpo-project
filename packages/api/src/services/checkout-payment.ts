import { z } from "zod";

/**
 * How a buyer pays at checkout (client Check out.pdf 2026-12-21): Pay now
 * opens Cash (handed over at the store), Bank or Online pay; COD is paid at
 * the door; Pay later has no method yet. The wallets are from older pages.
 */
export const checkoutPaymentMethodSchema = z
  .enum(["cash_on_delivery", "cash", "bank_transfer", "card", "bkash", "nagad"])
  .nullable();

export type CheckoutPaymentMethodInput = z.infer<
  typeof checkoutPaymentMethodSchema
>;

/** The buyer's transaction ID, typed beside Pay now. */
export const checkoutPaymentReferenceSchema = z
  .string()
  .trim()
  .max(180)
  .optional();

/**
 * What the order row keeps. Its column has no "cash" value, so cash paid now
 * is an empty method on a pay_now order; the payment row says "cash".
 */
export function orderPaymentMethod(method: CheckoutPaymentMethodInput) {
  return method === "cash" ? null : method;
}

export function checkoutPaymentProvider(method: string) {
  if (method === "cash") return "store_cash";
  if (method === "bank_transfer") return "manual_bank";
  if (method === "cash_on_delivery") return "delivery";
  return "manual_online";
}
