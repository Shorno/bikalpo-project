import { db } from "@bikalpo-project/db";
import {
  productVariant,
  retailerOffer,
  retailerOfferApplication,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";

import { getOwnerPosCatalog } from "./owner-pos-store";
import { calculateBuyXGetYDiscount } from "./retailer-buy-x-get-y";
import { resolveTemplateProductIdentities } from "./retailer-offer-variant-identity";
import { storeOfferNote } from "./store-offer-note";

export type OfferBasketLine = {
  variantId: number;
  productId: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type AppliedRetailerOffer = {
  offerId: number;
  code: string;
  name: string;
  discountAmount: number;
  salesAmount: number;
};

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function dhakaTime(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function isInCustomTime(
  now: Date,
  startTime: string | null,
  endTime: string | null,
) {
  if (!startTime || !endTime) return false;
  const current = dhakaTime(now);
  if (startTime <= endTime) return current >= startTime && current <= endTime;
  return current >= startTime || current <= endTime;
}

/** Whose offers: a retailer's shop or a wholesaler's warehouse. */
export type OfferOwnerKind = "shop" | "warehouse";

type OfferContext = Awaited<ReturnType<typeof loadOfferContext>>;

/**
 * A seller's running offers and what deciding between them needs, loaded
 * once so a store page can price many products without a query each.
 */
async function loadOfferContext(input: {
  ownerId: string;
  ownerKind: OfferOwnerKind;
  now: Date;
}) {
  const now = input.now;
  const offers = await db
    .select()
    .from(retailerOffer)
    .where(
      and(
        eq(retailerOffer.shopId, input.ownerId),
        inArray(retailerOffer.status, ["active", "scheduled"]),
        sql`${retailerOffer.startDate} <= ${now}`,
        sql`${retailerOffer.endDate} > ${now}`,
        sql`${retailerOffer.deactivatedAt} IS NULL`,
      ),
    );
  if (offers.length === 0) return null;

  const [catalog, usage] = await Promise.all([
    getOwnerPosCatalog({ kind: input.ownerKind, id: input.ownerId }),
    db
      .select({
        offerId: retailerOfferApplication.retailerOfferId,
        count: sql<number>`count(*)::int`,
      })
      .from(retailerOfferApplication)
      .where(eq(retailerOfferApplication.shopId, input.ownerId))
      .groupBy(retailerOfferApplication.retailerOfferId),
  ]);
  const categoryByVariant = new Map(
    catalog.map((row) => [row.variantId, row.categoryId]),
  );
  const templateVariantIds = [
    ...new Set(
      offers
        .flatMap((offer) => [
          ...offer.templateSnapshot.buyProducts,
          ...offer.templateSnapshot.getProducts,
        ])
        .map((product) => product.variantId)
        .filter((id): id is number => id != null),
    ),
  ];
  const sourceVariants =
    templateVariantIds.length > 0
      ? await db
          .select({
            variantId: productVariant.id,
            catalogVariantId: productVariant.catalogVariantId,
          })
          .from(productVariant)
          .where(inArray(productVariant.id, templateVariantIds))
      : [];
  const useCount = new Map(usage.map((row) => [row.offerId, row.count]));
  return { now, offers, catalog, categoryByVariant, sourceVariants, useCount };
}

/** Whether an offer may run now for this buyer, before looking at the cart. */
function offerOpen(
  context: NonNullable<OfferContext>,
  offer: NonNullable<OfferContext>["offers"][number],
  buyer: { customerKey?: string | null; areaId?: number | null },
) {
  if (
    !offer.allDay &&
    !isInCustomTime(context.now, offer.startTime, offer.endTime)
  ) {
    return false;
  }
  if (
    offer.maximumLimit != null &&
    (context.useCount.get(offer.id) ?? 0) >= offer.maximumLimit
  ) {
    return false;
  }
  if (
    offer.targetType === "specific_customers" &&
    (!buyer.customerKey || !offer.targetCustomerKeys.includes(buyer.customerKey))
  ) {
    return false;
  }
  if (
    offer.targetType === "area" &&
    (!buyer.areaId || !offer.targetAreaIds.includes(buyer.areaId))
  ) {
    return false;
  }
  return true;
}

/** A Buy X Get Y offer's buy and get products as this seller's variants. */
function resolveComboProducts(
  context: NonNullable<OfferContext>,
  offer: NonNullable<OfferContext>["offers"][number],
) {
  const resolvedProducts = resolveTemplateProductIdentities(
    [
      ...offer.templateSnapshot.buyProducts,
      ...offer.templateSnapshot.getProducts,
    ],
    context.sourceVariants,
    context.catalog,
  );
  const toOwner = (product: (typeof resolvedProducts)[number]) => ({
    ...product,
    variantId: product.ownerVariantId ?? undefined,
  });
  return {
    buyProducts: resolvedProducts
      .slice(0, offer.templateSnapshot.buyProducts.length)
      .map(toOwner),
    getProducts: resolvedProducts
      .slice(offer.templateSnapshot.buyProducts.length)
      .map(toOwner),
  };
}

/** The best offer for a basket out of an already loaded context. */
function bestOffer(
  context: NonNullable<OfferContext>,
  input: {
    lines: OfferBasketLine[];
    customerKey?: string | null;
    areaId?: number | null;
  },
): AppliedRetailerOffer | null {
  const { categoryByVariant } = context;
  const candidates: AppliedRetailerOffer[] = [];
  // The whole cart's total, for offers with a minimum order (item 17).
  const basketTotal = input.lines.reduce(
    (sum, line) => sum + line.lineTotal,
    0,
  );

  for (const offer of context.offers) {
    if (!offerOpen(context, offer, input)) continue;
    if (basketTotal + 0.005 < Number(offer.minimumOrderAmount ?? 0)) continue;

    if (offer.offerType === "buy_x_get_y") {
      const { buyProducts: resolvedBuyProducts, getProducts: resolvedGetProducts } =
        resolveComboProducts(context, offer);
      const result = calculateBuyXGetYDiscount({
        lines: input.lines,
        buyProducts: resolvedBuyProducts,
        getProducts: resolvedGetProducts,
        benefitType: offer.discountType as
          | "free_product"
          | "percentage_discount"
          | "fixed_price",
        benefitValue:
          offer.discountValue == null ? null : Number(offer.discountValue),
        maxApplications: offer.templateSnapshot.maxUsePerOrder,
      });
      if (!result) continue;
      candidates.push({
        offerId: offer.id,
        code: offer.code,
        name: offer.name,
        discountAmount: result.discountAmount,
        salesAmount: result.salesAmount,
      });
      continue;
    }

    const qualifying = input.lines.filter((line) => {
      if (offer.applyTo === "all_products") return true;
      if (offer.applyTo === "product") {
        return offer.variantId
          ? line.variantId === offer.variantId
          : line.productId === offer.productId;
      }
      return categoryByVariant.get(line.variantId) === offer.categoryId;
    });
    const quantity = qualifying.reduce((sum, line) => sum + line.quantity, 0);
    const salesAmount = qualifying.reduce(
      (sum, line) => sum + line.lineTotal,
      0,
    );
    if (quantity < Number(offer.minimumQuantity) || salesAmount <= 0) continue;

    let discountAmount = 0;
    if (offer.offerType === "percentage") {
      discountAmount =
        salesAmount * Math.min(Number(offer.discountValue ?? 0), 100) * 0.01;
    } else if (offer.offerType === "flat") {
      discountAmount = Math.min(Number(offer.discountValue ?? 0), salesAmount);
    }
    discountAmount = roundMoney(Math.min(discountAmount, salesAmount));
    if (discountAmount <= 0) continue;
    candidates.push({
      offerId: offer.id,
      code: offer.code,
      name: offer.name,
      discountAmount,
      salesAmount: roundMoney(salesAmount),
    });
  }

  return (
    candidates.sort(
      (left, right) => right.discountAmount - left.discountAmount,
    )[0] ?? null
  );
}

/**
 * Returns the single best eligible offer for a basket. Choosing one offer
 * avoids undocumented stacking while still guaranteeing automatic use.
 * `shopId` is the seller's user id: a retailer's shop or, with ownerKind
 * "warehouse", a wholesaler (client 2026-12-20, item 16).
 */
export async function evaluateRetailerOffer(input: {
  shopId: string;
  ownerKind?: OfferOwnerKind;
  lines: OfferBasketLine[];
  customerKey?: string | null;
  areaId?: number | null;
  now?: Date;
}): Promise<AppliedRetailerOffer | null> {
  if (input.lines.length === 0) return null;
  const context = await loadOfferContext({
    ownerId: input.shopId,
    ownerKind: input.ownerKind ?? "shop",
    now: input.now ?? new Date(),
  });
  if (!context) return null;
  return bestOffer(context, input);
}

export type StoreOfferPrice = {
  offerId: number;
  /** "Save 6%", "Save ৳200" or "Buy 2 Get 1". */
  label: string;
  /** One unit's price after the offer; null for Buy X Get Y. */
  offerPrice: number | null;
  /** A percentage offer's rate, so a lower (Exchange) price scales too. */
  percent: number | null;
  discountAmount: number;
};

/**
 * Each product's best offer as a store card shows it (client 2026-12-20,
 * item 16, ghorerbazar.com pattern): only offers any buyer gets on one unit,
 * so the card never promises a price the checkout will not give. Offers for
 * chosen customers or areas, and ones needing more than one unit, wait for
 * the cart. A Buy X Get Y offer is labelled on every product it can be
 * bought with.
 */
export async function getStoreOfferPrices(
  input: StoreOffersInput,
): Promise<Map<number, StoreOfferPrice>> {
  return (await getStoreOffers(input)).prices;
}

export type StoreOfferNote = { offerId: number; text: string };

type StoreOffersInput = {
  ownerId: string;
  ownerKind: OfferOwnerKind;
  items: { variantId: number; productId: number; unitPrice: number }[];
  now?: Date;
};

/**
 * The card prices, plus one line for each offer open to every buyer that a
 * card can't show: ones needing an order total or several units.
 */
export async function getStoreOffers(input: StoreOffersInput): Promise<{
  prices: Map<number, StoreOfferPrice>;
  notes: StoreOfferNote[];
}> {
  const prices = new Map<number, StoreOfferPrice>();
  const notes: StoreOfferNote[] = [];
  const context = await loadOfferContext({
    ownerId: input.ownerId,
    ownerKind: input.ownerKind,
    now: input.now ?? new Date(),
  });
  if (!context) return { prices, notes };

  for (const offer of context.offers) {
    if (!offerOpen(context, offer, {})) continue;
    const text = storeOfferNote(offer);
    if (text) notes.push({ offerId: offer.id, text });
  }
  notes.sort((left, right) => right.offerId - left.offerId);

  const comboLabels = new Map<number, { offerId: number; label: string }>();
  for (const offer of context.offers) {
    if (offer.offerType !== "buy_x_get_y" || !offerOpen(context, offer, {})) {
      continue;
    }
    const { buyProducts } = resolveComboProducts(context, offer);
    const buy = offer.templateSnapshot.buyProducts.reduce(
      (sum, product) => sum + product.quantity,
      0,
    );
    const get = offer.templateSnapshot.getProducts.reduce(
      (sum, product) => sum + product.quantity,
      0,
    );
    const label = `Buy ${buy || Number(offer.minimumQuantity)} Get ${get || 1}`;
    for (const product of buyProducts) {
      if (product.variantId != null && !comboLabels.has(product.variantId)) {
        comboLabels.set(product.variantId, { offerId: offer.id, label });
      }
    }
  }

  for (const item of input.items) {
    if (!(item.unitPrice > 0)) continue;
    const applied = bestOffer(context, {
      lines: [
        {
          variantId: item.variantId,
          productId: item.productId,
          quantity: 1,
          unitPrice: item.unitPrice,
          lineTotal: item.unitPrice,
        },
      ],
    });
    const offer = applied
      ? context.offers.find((row) => row.id === applied.offerId)
      : null;
    if (applied && offer && offer.offerType !== "buy_x_get_y") {
      const percent = Math.round((applied.discountAmount / item.unitPrice) * 100);
      prices.set(item.variantId, {
        offerId: applied.offerId,
        label:
          offer.offerType === "percentage"
            ? `Save ${Number(offer.discountValue ?? 0)}%`
            : percent > 0
              ? `Save ৳${applied.discountAmount.toLocaleString("en-IN")}`
              : "Offer",
        offerPrice: roundMoney(item.unitPrice - applied.discountAmount),
        percent:
          offer.offerType === "percentage"
            ? Math.min(Number(offer.discountValue ?? 0), 100)
            : null,
        discountAmount: applied.discountAmount,
      });
      continue;
    }
    const combo = comboLabels.get(item.variantId);
    if (combo) {
      prices.set(item.variantId, {
        offerId: combo.offerId,
        label: combo.label,
        offerPrice: null,
        percent: null,
        discountAmount: 0,
      });
    }
  }
  return { prices, notes };
}
