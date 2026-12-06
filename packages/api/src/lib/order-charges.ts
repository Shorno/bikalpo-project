/**
 * Order charges a wholesaler sets when confirming an order (client document,
 * 2026-12): Discount, VAT, Delivery Charge and Other Charge. Each is entered
 * as a percentage (the amount is worked out) or as a fixed amount.
 *
 * Percent bases: Discount, Delivery and Other are a share of the subtotal;
 * VAT is a share of the subtotal after discount.
 *
 * Pure — shared by the API and the web app's live preview.
 */

export const ORDER_CHARGE_KEYS = [
  "discount",
  "vat",
  "delivery",
  "other",
] as const;

export type OrderChargeKey = (typeof ORDER_CHARGE_KEYS)[number];

export type OrderChargeEntry = {
  mode: "percent" | "amount";
  value: number;
};

export type OrderChargeEntries = Record<OrderChargeKey, OrderChargeEntry>;

/** Stored on the order: the percentage for each charge entered as one. */
export type OrderChargeRates = Partial<Record<OrderChargeKey, number>>;

export type OrderChargeAmounts = {
  subtotal: number;
  discount: number;
  vat: number;
  delivery: number;
  other: number;
  total: number;
  rates: OrderChargeRates;
};

const round = (value: number) => Math.round(value * 100) / 100;
const clean = (value: number) =>
  Number.isFinite(value) ? Math.max(0, value) : 0;

function resolve(entry: OrderChargeEntry, base: number) {
  const value = clean(entry.value);
  if (entry.mode === "percent") {
    const percent = Math.min(100, value);
    return { amount: round((base * percent) / 100), percent };
  }
  return { amount: round(value), percent: undefined };
}

export function computeOrderCharges(
  subtotalInput: number,
  entries: OrderChargeEntries,
): OrderChargeAmounts {
  const subtotal = round(clean(subtotalInput));
  const rates: OrderChargeRates = {};

  const discount = resolve(entries.discount, subtotal);
  const discountAmount = Math.min(subtotal, discount.amount);
  if (discount.percent !== undefined) rates.discount = discount.percent;

  const vat = resolve(entries.vat, subtotal - discountAmount);
  if (vat.percent !== undefined) rates.vat = vat.percent;

  const delivery = resolve(entries.delivery, subtotal);
  if (delivery.percent !== undefined) rates.delivery = delivery.percent;

  const other = resolve(entries.other, subtotal);
  if (other.percent !== undefined) rates.other = other.percent;

  return {
    subtotal,
    discount: discountAmount,
    vat: vat.amount,
    delivery: delivery.amount,
    other: other.amount,
    total: round(
      subtotal - discountAmount + vat.amount + delivery.amount + other.amount,
    ),
    rates,
  };
}

/** "5%" style label for a stored rate, or "" when the charge was an amount. */
export function orderChargeRateLabel(rate: number | null | undefined) {
  if (rate === undefined || rate === null) return "";
  return `${Number(rate.toFixed(2))}%`;
}
