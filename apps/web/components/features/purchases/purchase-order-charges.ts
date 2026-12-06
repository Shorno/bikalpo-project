import {
  type OrderChargeRates,
  orderChargeRateLabel,
} from "@bikalpo-project/api/lib/order-charges";

/** The money lines of a purchase, from subtotal down to grand total. */
export type PurchaseCharges = {
  subtotal: number;
  discount: number;
  vat: number;
  deliveryCharge: number;
  otherCharge: number;
  grandTotal: number;
  /** e.g. " (5%)" when the supplier entered the charge as a percentage. */
  percent: { discount: string; vat: string; delivery: string; other: string };
};

type ChargeFields = {
  subtotal?: unknown;
  discount?: unknown;
  taxAmount?: unknown;
  shippingCost?: unknown;
  deliveryFee?: unknown;
  shippingFee?: unknown;
  otherCharge?: unknown;
  chargeRates?: OrderChargeRates | null;
  total?: unknown;
};

const amount = (value: unknown) => Number(value) || 0;
const round = (value: number) => Math.round(value * 100) / 100;
const label = (rate: number | undefined) => {
  const text = orderChargeRateLabel(rate);
  return text ? ` (${text})` : "";
};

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
  // The supplier's Other Charge; older orders keep whatever the total holds
  // beyond the itemised lines.
  const storedOther = amount(order.otherCharge);
  const otherCharge =
    storedOther > 0
      ? storedOther
      : Math.max(
          0,
          round(grandTotal - (subtotal - discount + vat + deliveryCharge)),
        );
  const rates = order.chargeRates ?? {};
  const discountRate =
    rates.discount ??
    (subtotal > 0 && discount > 0
      ? Math.round((discount / subtotal) * 1000) / 10
      : undefined);
  return {
    subtotal,
    discount,
    vat,
    deliveryCharge,
    otherCharge,
    grandTotal,
    percent: {
      discount: discount > 0 ? label(discountRate) : "",
      vat: vat > 0 ? label(rates.vat) : "",
      delivery: deliveryCharge > 0 ? label(rates.delivery) : "",
      other: otherCharge > 0 ? label(rates.other) : "",
    },
  };
}
