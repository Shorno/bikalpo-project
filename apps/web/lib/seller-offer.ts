import {
  calculateOfferTotals,
  type OfferDiscountType,
  type OfferTotals,
} from "@bikalpo-project/api/services/open-order-domain";

/** What the seller types, kept as text so a box can be empty. */
export type OfferDraft = {
  discountType: OfferDiscountType;
  discountValue: string;
  deliveryCharge: string;
  otherCharge: string;
};

type OfferLine = {
  quantity: number;
  retailerPrice: number;
  referencePrice: number;
};

const typed = (value: string) => (value.trim() === "" ? 0 : Number(value));

/** The numbers the offer is sent with. */
export function offerCharges(draft: OfferDraft) {
  return {
    discountType: draft.discountType,
    discountValue: typed(draft.discountValue),
    deliveryCharge: typed(draft.deliveryCharge),
    otherCharge: typed(draft.otherCharge),
  };
}

/** The seller's live totals, by the server's own rules, or what is wrong. */
export function draftTotals(
  lines: readonly OfferLine[],
  draft: OfferDraft,
): { totals: OfferTotals; problem: string | null } {
  try {
    return {
      totals: calculateOfferTotals({
        lines: lines.map((line) => ({
          quantity: line.quantity,
          unitPrice: line.retailerPrice,
        })),
        ...offerCharges(draft),
      }),
      problem: null,
    };
  } catch (error) {
    const itemSubtotal = lines.reduce(
      (sum, line) => sum + line.quantity * line.retailerPrice,
      0,
    );
    return {
      totals: {
        itemSubtotal,
        discountAmount: 0,
        deliveryCharge: 0,
        otherCharge: 0,
        finalTotal: itemSubtotal,
      },
      problem: error instanceof Error ? error.message : "Check the amounts.",
    };
  }
}

/** The customer's side: the platform's prices, with no charges yet. */
export function customerTotals(lines: readonly OfferLine[]): OfferTotals {
  const itemSubtotal = lines.reduce(
    (sum, line) => sum + line.quantity * line.referencePrice,
    0,
  );
  return {
    itemSubtotal,
    discountAmount: 0,
    deliveryCharge: 0,
    otherCharge: 0,
    finalTotal: itemSubtotal,
  };
}
