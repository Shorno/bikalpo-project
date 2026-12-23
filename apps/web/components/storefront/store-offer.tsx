import { BadgePercent } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * A store product's best offer, as the store APIs send it (client
 * 2026-12-20, item 16; ghorerbazar.com's cards and product pages).
 */
export type StoreOffer = {
  offerId: number;
  /** "Save 6%", "Save ৳200" or "Buy 2 Get 1". */
  label: string;
  /** One unit's price after the offer; null for Buy X Get Y. */
  offerPrice: number | null;
  percent: number | null;
  discountAmount: number;
};

/**
 * One unit's price after the offer at the price being shown, which can be
 * the Exchange price: a percentage scales, a flat amount stays (never below
 * zero). Null when the offer has no unit price (Buy X Get Y) or no offer.
 */
export function offerUnitPrice(
  offer: StoreOffer | null | undefined,
  price: number,
): number | null {
  if (!offer || offer.offerPrice == null || !(price > 0)) return null;
  const off =
    offer.percent != null
      ? (price * offer.percent) / 100
      : Math.min(offer.discountAmount, price);
  if (!(off > 0)) return null;
  return Math.max(0, Math.round((price - off) * 100) / 100);
}

function money(value: number) {
  return `৳${value.toLocaleString("en-BD")}`;
}

/** The green tag on a product photo's top-right corner. */
export function OfferTag({
  offer,
  className,
}: {
  offer: StoreOffer | null | undefined;
  className?: string;
}) {
  if (!offer) return null;
  return (
    <span
      className={cn(
        "pointer-events-none absolute top-2 right-2 z-10 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold leading-4 text-white",
        className,
      )}
    >
      {offer.label}
    </span>
  );
}

/**
 * The price as the offer changes it: the offer price, then the old price
 * struck through. Without a unit offer, the plain price.
 */
export function OfferPrice({
  price,
  offer,
  priceClassName,
  oldPriceClassName,
}: {
  price: number;
  offer: StoreOffer | null | undefined;
  priceClassName?: string;
  oldPriceClassName?: string;
}) {
  const offerPrice = offerUnitPrice(offer, price);
  if (offerPrice == null) {
    return <span className={priceClassName}>{money(price)}</span>;
  }
  return (
    <>
      <span className={priceClassName}>{money(offerPrice)}</span>
      <span
        className={cn(
          "text-xs text-muted-foreground line-through",
          oldPriceClassName,
        )}
      >
        <span className="sr-only">Was </span>
        {money(price)}
      </span>
    </>
  );
}

/**
 * Offers no product card can show, one short line each: "৳200 off orders of
 * ৳10,000 or more". Nothing when there are none.
 */
export function StoreOfferNotes({
  notes,
  className,
}: {
  notes: { offerId: number; text: string }[] | undefined;
  className?: string;
}) {
  if (!notes?.length) return null;
  return (
    <ul
      aria-label="Store offers"
      className={cn("flex flex-wrap gap-x-5 gap-y-1.5 text-sm", className)}
    >
      {notes.map((note) => (
        <li key={note.offerId} className="flex items-start gap-1.5 font-medium">
          <BadgePercent
            className="mt-0.5 size-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          {note.text}
        </li>
      ))}
    </ul>
  );
}
