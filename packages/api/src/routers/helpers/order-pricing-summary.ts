import { z } from "zod";
import {
  computeOrderCharges,
  type OrderChargeEntries,
  type OrderChargeRates,
} from "../../lib/order-charges";

/**
 * What an order comes to once its seller approved quantities and charges,
 * the same for a wholesaler's and a retailer's incoming orders.
 */

function toNumber(value: unknown) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getOrderDiscountPercent(
  orderData: {
    orderSource: string | null;
    subtotal: string;
    discount: string;
  },
  sourceEstimate?: { discountPercent: string | null } | null,
) {
  const estimateDiscountPercent = toNumber(sourceEstimate?.discountPercent);
  if (orderData.orderSource === "estimate" && estimateDiscountPercent > 0) {
    return estimateDiscountPercent;
  }

  const orderSubtotal = toNumber(orderData.subtotal);
  if (orderSubtotal <= 0) return 0;

  return (toNumber(orderData.discount) / orderSubtotal) * 100;
}

export const orderChargeEntrySchema = z.object({
  mode: z.enum(["percent", "amount"]),
  value: z.number().min(0).max(100_000_000),
});
export const orderChargeEntriesSchema = z.object({
  discount: orderChargeEntrySchema,
  vat: orderChargeEntrySchema,
  delivery: orderChargeEntrySchema,
  other: orderChargeEntrySchema,
});

export function buildOrderPricingSummary({
  orderData,
  approvedSubtotal,
  sourceEstimate,
  charges,
}: {
  orderData: {
    orderSource: string | null;
    subtotal: string;
    discount: string;
    shippingCost: string;
    taxAmount: string;
    otherCharge: string;
    chargeRates: OrderChargeRates | null;
  };
  approvedSubtotal: number;
  sourceEstimate?: {
    discountPercent: string | null;
    discountType?: "percent" | "amount" | null;
  } | null;
  /** The seller's entries while confirming; otherwise the stored ones. */
  charges?: OrderChargeEntries;
}) {
  const rates = orderData.chargeRates ?? {};
  const storedSubtotal = toNumber(orderData.subtotal);
  const storedDiscount = toNumber(orderData.discount);
  const storedVatBase = storedSubtotal - storedDiscount;
  // Orders confirmed before the charge entry existed keep their old maths:
  // discount and VAT follow the approved subtotal as a share, delivery and
  // other charges stay fixed.
  const entries: OrderChargeEntries = charges ?? {
    discount:
      rates.discount !== undefined
        ? { mode: "percent", value: rates.discount }
        : // A Taka discount on the estimate stays that Taka: its rounded %
          // comes back a few poisha off (৳200 as ৳199.91).
          orderData.orderSource === "estimate" &&
            sourceEstimate?.discountType === "amount"
          ? { mode: "amount", value: storedDiscount }
          : {
              mode: "percent",
              value: Math.max(
                0,
                getOrderDiscountPercent(orderData, sourceEstimate),
              ),
            },
    vat:
      rates.vat !== undefined
        ? { mode: "percent", value: rates.vat }
        : storedVatBase > 0
          ? {
              mode: "percent",
              value: (toNumber(orderData.taxAmount) / storedVatBase) * 100,
            }
          : { mode: "amount", value: toNumber(orderData.taxAmount) },
    delivery:
      rates.delivery !== undefined
        ? { mode: "percent", value: rates.delivery }
        : { mode: "amount", value: toNumber(orderData.shippingCost) },
    other:
      rates.other !== undefined
        ? { mode: "percent", value: rates.other }
        : { mode: "amount", value: toNumber(orderData.otherCharge) },
  };
  const result = computeOrderCharges(approvedSubtotal, entries);
  const discountPercent =
    entries.discount.mode === "percent"
      ? Math.min(100, Math.max(0, entries.discount.value))
      : result.subtotal > 0
        ? (result.discount / result.subtotal) * 100
        : 0;

  return {
    approvedSubtotal: result.subtotal.toFixed(2),
    discountAmount: result.discount.toFixed(2),
    discountPercent: discountPercent.toFixed(2),
    taxAmount: result.vat.toFixed(2),
    shippingCost: result.delivery.toFixed(2),
    otherCharge: result.other.toFixed(2),
    finalTotal: Math.max(0, result.total).toFixed(2),
    hasDiscount: result.discount > 0,
    /** The entries behind these amounts: what the % / ৳ form starts from. */
    chargeEntries: entries,
    chargeRates: charges ? result.rates : (orderData.chargeRates ?? null),
  };
}
