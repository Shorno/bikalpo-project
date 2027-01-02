const LABELS: Record<string, string> = {
  cash_on_delivery: "Cash on delivery",
  cash: "Cash",
  bank_transfer: "Bank",
  card: "Online pay",
  bkash: "bKash",
  nagad: "Nagad",
  credit: "Credit",
};

/**
 * How the buyer chose to pay at checkout. The order keeps no method for Pay
 * later or for cash handed over now; its payment plan tells them apart.
 */
export function orderPaymentLabel(
  order: {
    paymentMethod?: string | null;
    paymentPlan?: string | null;
  },
  /** What the buyer typed beside the method: "Bank - TX123". */
  reference?: string | null,
) {
  const method = order.paymentMethod
    ? (LABELS[order.paymentMethod] ?? order.paymentMethod.replaceAll("_", " "))
    : order.paymentPlan === "pay_later"
      ? "Pay later"
      : "Cash";
  return reference ? `${method} - ${reference}` : method;
}
