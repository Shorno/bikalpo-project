/** The money lines of a purchase, from subtotal down to grand total. */
export type PurchaseCharges = {
  subtotal: number;
  discount: number;
  /** e.g. " (5%)", or "" when there is no discount. */
  discountPercent: string;
  vat: number;
  deliveryCharge: number;
  otherCharge: number;
  grandTotal: number;
};

type ChargeFields = {
  subtotal?: unknown;
  discount?: unknown;
  taxAmount?: unknown;
  shippingCost?: unknown;
  deliveryFee?: unknown;
  shippingFee?: unknown;
  total?: unknown;
};

const amount = (value: unknown) => Number(value) || 0;
const round = (value: number) => Math.round(value * 100) / 100;

export function purchaseCharges(order: ChargeFields): PurchaseCharges {
  const subtotal = amount(order.subtotal);
  const discount = amount(order.discount);
  const vat = amount(order.taxAmount);
  // Checkout stores shippingCost as deliveryFee + shippingFee, so the fee
  // columns are only a fallback for orders that never set shippingCost.
  const shippingCost = amount(order.shippingCost);
  const deliveryCharge =
    shippingCost > 0
      ? shippingCost
      : amount(order.deliveryFee) + amount(order.shippingFee);
  const grandTotal = amount(order.total);
  // Whatever the total holds beyond the itemised lines.
  const otherCharge = Math.max(
    0,
    round(grandTotal - (subtotal - discount + vat + deliveryCharge)),
  );
  return {
    subtotal,
    discount,
    discountPercent:
      subtotal > 0 && discount > 0
        ? ` (${Math.round((discount / subtotal) * 1000) / 10}%)`
        : "",
    vat,
    deliveryCharge,
    otherCharge,
    grandTotal,
  };
}
