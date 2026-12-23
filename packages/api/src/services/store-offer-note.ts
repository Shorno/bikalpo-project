/** What an offer's store line needs, as `retailer_offer` keeps it. */
export type StoreOfferNoteSource = {
  offerType: string;
  discountValue: string | number | null;
  applyTo: string;
  productName: string | null;
  categoryName: string | null;
  minimumQuantity: string | number;
  minimumOrderAmount: string | number | null;
};

// "Omera Omera LPG Gas Cylinder" → "Omera LPG Gas Cylinder": the brand was
// put in front of a name that already starts with it.
export function withoutRepeatedBrand(name: string | null) {
  return name?.replace(/^(.+?) \1\b/i, "$1") ?? null;
}

function money(value: number) {
  return `৳${value.toLocaleString("en-IN")}`;
}

/**
 * One line for an offer a product card can't show, because one unit doesn't
 * get it: "৳200 off orders of ৳10,000 or more". Null when the card's own tag
 * already shows the offer.
 */
export function storeOfferNote(offer: StoreOfferNoteSource): string | null {
  if (offer.offerType !== "percentage" && offer.offerType !== "flat") {
    return null;
  }
  const minimumOrder = Number(offer.minimumOrderAmount ?? 0);
  const minimumQuantity = Number(offer.minimumQuantity);
  if (!(minimumOrder > 0) && !(minimumQuantity > 1)) return null;

  const value = Number(offer.discountValue ?? 0);
  if (!(value > 0)) return null;
  const benefit = `${offer.offerType === "percentage" ? `${value}%` : money(value)} off`;
  const target =
    offer.applyTo === "category"
      ? offer.categoryName
      : offer.applyTo === "product"
        ? withoutRepeatedBrand(offer.productName)
        : null;
  const product = target ? ` ${target}` : "";
  const quantity =
    minimumQuantity > 1 ? ` when you buy ${minimumQuantity} or more` : "";
  if (!(minimumOrder > 0)) return `${benefit}${product}${quantity}`;
  const order = `orders of ${money(minimumOrder)} or more`;
  return product || quantity
    ? `${benefit}${product}${quantity} on ${order}`
    : `${benefit} ${order}`;
}
