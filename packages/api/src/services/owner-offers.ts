import { db } from "@bikalpo-project/db";
import {
  area,
  type OfferTemplateProduct,
  offerTemplate,
  productVariant,
  retailerOffer,
  retailerOfferApplication,
  sellerAreaMapping,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";

import { getOwnerPosCatalog } from "./owner-pos-store";
import { resolveTemplateProductIdentities } from "./retailer-offer-variant-identity";

/**
 * Offers a seller builds from an Admin offer template: the retailer's My
 * Offers page and the wholesaler's Promotions page (user, 2026-12-16) run on
 * this one implementation. Offers live in `retailer_offer`, keyed by the
 * owner's user id (`shop_id`), so a wholesaler's offers sit beside the
 * retailers' without a new table.
 */
export type OfferOwner = {
  kind: "shop" | "warehouse";
  id: string;
  name: string;
};

export const offerStatusSchema = z.enum([
  "active",
  "scheduled",
  "expired",
  "draft",
]);
export const offerTypeSchema = z.enum(["percentage", "flat", "buy_x_get_y"]);
const applyToSchema = z.enum(["product", "category", "all_products"]);
const targetTypeSchema = z.enum([
  "all_customers",
  "specific_customers",
  "area",
]);

export const editableOfferSchema = z
  .object({
    name: z.string().trim().min(3).max(255),
    applyTo: applyToSchema,
    productId: z.number().int().positive().nullable().optional(),
    variantId: z.number().int().positive().nullable().optional(),
    categoryId: z.number().int().positive().nullable().optional(),
    discountValue: z.coerce.number().positive().nullable().optional(),
    minimumQuantity: z.coerce.number().positive(),
    /** Cart total the offer needs (item 17); 0 = none. */
    minimumOrderAmount: z.coerce.number().nonnegative().default(0),
    maximumLimit: z.coerce.number().int().positive().nullable().optional(),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
    allDay: z.boolean(),
    startTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable()
      .optional(),
    endTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable()
      .optional(),
    targetType: targetTypeSchema,
    targetCustomerKeys: z.array(z.string().min(1)).default([]),
    targetAreaIds: z.array(z.number().int().positive()).default([]),
  })
  .superRefine((value, context) => {
    if (new Date(value.endDate) <= new Date(value.startDate)) {
      context.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be after the start date",
      });
    }
    if (value.applyTo === "product" && !value.productId && !value.variantId) {
      context.addIssue({
        code: "custom",
        path: ["productId"],
        message: "Select a product",
      });
    }
    if (value.applyTo === "category" && !value.categoryId) {
      context.addIssue({
        code: "custom",
        path: ["categoryId"],
        message: "Select a category",
      });
    }
    if (
      value.targetType === "specific_customers" &&
      value.targetCustomerKeys.length === 0
    ) {
      context.addIssue({
        code: "custom",
        path: ["targetCustomerKeys"],
        message: "Select at least one customer",
      });
    }
    if (value.targetType === "area" && value.targetAreaIds.length === 0) {
      context.addIssue({
        code: "custom",
        path: ["targetAreaIds"],
        message: "Select at least one area",
      });
    }
    if (!value.allDay && (!value.startTime || !value.endTime)) {
      context.addIssue({
        code: "custom",
        path: ["startTime"],
        message: "Enter the custom start and end time",
      });
    }
  });

export const dashboardInputSchema = z
  .object({
    search: z.string().trim().max(120).optional(),
    status: offerStatusSchema.optional(),
    type: offerTypeSchema.optional(),
    dateRange: z.enum(["today", "week", "month"]).optional(),
  })
  .optional();

export const offerIdInputSchema = z.object({
  id: z.number().int().positive(),
});

export const createOfferInputSchema = editableOfferSchema.extend({
  templateId: z.number().int().positive(),
  activation: z.enum(["activate", "draft"]),
});

export const updateOfferInputSchema = z.object({
  id: z.number().int().positive(),
  data: editableOfferSchema,
});

export const offerActionInputSchema = z.object({
  id: z.number().int().positive(),
  action: z.enum(["activate", "pause", "deactivate"]),
});

type SupportedType = z.infer<typeof offerTypeSchema>;

function supportedType(
  template: typeof offerTemplate.$inferSelect,
): SupportedType | null {
  if (template.type === "combo" && template.comboRule === "buy_x_get_y") {
    return "buy_x_get_y";
  }
  // An Order Total template (item 17) runs as a flat or % offer on the
  // whole store with a minimum order.
  if (template.type !== "discount" && template.type !== "order_total") {
    return null;
  }
  if (template.benefitType === "percentage_discount") return "percentage";
  if (template.benefitType === "fixed_discount") return "flat";
  return null;
}

/** Whether an offer or template is the Admin's Order Total kind (item 17). */
function isOrderTotal(templateType: string | null | undefined) {
  return templateType === "order_total";
}

/**
 * An Order Total offer must cover the whole store and name its minimum
 * order; returns the input with the whole store chosen.
 */
function orderTotalInput<T extends z.infer<typeof editableOfferSchema>>(
  input: T,
): T {
  if (!(input.minimumOrderAmount > 0)) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Enter the minimum order amount",
    });
  }
  return {
    ...input,
    applyTo: "all_products",
    productId: null,
    variantId: null,
    categoryId: null,
  };
}

function typeLabel(type: SupportedType, templateType?: string | null) {
  if (isOrderTotal(templateType)) return "Order Total";
  if (type === "percentage") return "% Discount";
  if (type === "flat") return "Flat Discount";
  return "Buy X Get Y";
}

/** Template locations each kind of seller can run an offer in. */
const OWNER_LOCATIONS: Record<OfferOwner["kind"], string[]> = {
  shop: ["all_stores", "selected_stores", "online_store"],
  warehouse: ["all_stores", "warehouse", "online_store"],
};

function templateAudienceCondition(kind: OfferOwner["kind"]) {
  return kind === "shop"
    ? eq(offerTemplate.targetRetailers, true)
    : eq(offerTemplate.targetWholesalers, true);
}

function availableToOwner(
  kind: OfferOwner["kind"],
  template: typeof offerTemplate.$inferSelect,
) {
  return template.applyLocations.some((location) =>
    OWNER_LOCATIONS[kind].includes(location),
  );
}

function assertDiscountValue(
  offerType: SupportedType,
  discountValue: number | null | undefined,
) {
  if (offerType !== "buy_x_get_y" && discountValue == null) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Enter a discount value",
    });
  }
  if (offerType === "percentage" && Number(discountValue) > 100) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Percentage discount cannot exceed 100%",
    });
  }
}

function currentStatus(offer: typeof retailerOffer.$inferSelect) {
  const now = Date.now();
  if (offer.status === "draft") return "draft" as const;
  if (offer.endDate.getTime() <= now) return "expired" as const;
  if (offer.startDate.getTime() > now) return "scheduled" as const;
  return "active" as const;
}

async function syncLifecycle(ownerId: string) {
  const now = new Date();
  await db
    .update(retailerOffer)
    .set({ status: "expired", updatedAt: now })
    .where(
      and(
        eq(retailerOffer.shopId, ownerId),
        inArray(retailerOffer.status, ["active", "scheduled"]),
        lte(retailerOffer.endDate, now),
      ),
    );
  await db
    .update(retailerOffer)
    .set({ status: "active", updatedAt: now })
    .where(
      and(
        eq(retailerOffer.shopId, ownerId),
        eq(retailerOffer.status, "scheduled"),
        lte(retailerOffer.startDate, now),
      ),
    );
}

function offerCode() {
  return `OFF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

function applicationMap(
  rows: Array<typeof retailerOfferApplication.$inferSelect>,
) {
  const map = new Map<
    number,
    { ordersApplied: number; totalDiscount: number; salesGenerated: number }
  >();
  for (const row of rows) {
    const current = map.get(row.retailerOfferId) ?? {
      ordersApplied: 0,
      totalDiscount: 0,
      salesGenerated: 0,
    };
    current.ordersApplied += 1;
    current.totalDiscount += Number(row.discountAmount);
    current.salesGenerated += Number(row.salesAmount);
    map.set(row.retailerOfferId, current);
  }
  return map;
}

function discountSummary(offer: typeof retailerOffer.$inferSelect) {
  if (offer.offerType === "percentage") {
    return `${Number(offer.discountValue ?? 0)}% OFF`;
  }
  if (offer.offerType === "flat") {
    return `৳ ${Number(offer.discountValue ?? 0)} OFF`;
  }
  const buy = offer.templateSnapshot.buyProducts.reduce(
    (sum, product) => sum + product.quantity,
    0,
  );
  const get = offer.templateSnapshot.getProducts.reduce(
    (sum, product) => sum + product.quantity,
    0,
  );
  return `Buy ${buy || Number(offer.minimumQuantity)} Get ${get || 1}`;
}

/**
 * The offer list's Product Name (client 2026-12-21): one product's name, or
 * "3 Products" when a combo covers several.
 */
function productListName(offer: typeof retailerOffer.$inferSelect) {
  if (offer.offerType !== "buy_x_get_y") return productSummary(offer);
  const products = [
    ...offer.templateSnapshot.buyProducts,
    ...offer.templateSnapshot.getProducts,
  ];
  const ids = new Set(products.map((product) => product.productId));
  if (ids.size === 1 && products[0]) {
    return withoutRepeatedBrand(
      `${products[0].brandName ? `${products[0].brandName} ` : ""}${products[0].name}`,
    ) ?? products[0].name;
  }
  return `${ids.size} Products`;
}

/** The offer list's Offer column: "10% Off", "৳100 Off", "Buy 3 Get 1". */
function offerListLabel(offer: typeof retailerOffer.$inferSelect) {
  const minimumOrder = Number(offer.minimumOrderAmount ?? 0);
  // "৳100 Off on ৳10,000+" for an order-total offer (item 17).
  const onOrder =
    minimumOrder > 0 ? ` on ৳${minimumOrder.toLocaleString("en-IN")}+` : "";
  if (offer.offerType === "percentage") {
    return `${Number(offer.discountValue ?? 0)}% Off${onOrder}`;
  }
  if (offer.offerType === "flat") {
    return `৳${Number(offer.discountValue ?? 0).toLocaleString("en-IN")} Off${onOrder}`;
  }
  return `${discountSummary(offer)}${onOrder}`;
}

function productSummary(offer: typeof retailerOffer.$inferSelect) {
  if (offer.offerType === "buy_x_get_y") {
    const buy = offer.templateSnapshot.buyProducts
      .map(
        (product) =>
          `${product.brandName ? `${product.brandName} ` : ""}${product.variantName || product.name} ×${product.quantity}`,
      )
      .join(" + ");
    const get = offer.templateSnapshot.getProducts
      .map(
        (product) =>
          `${product.brandName ? `${product.brandName} ` : ""}${product.variantName || product.name} ×${product.quantity}`,
      )
      .join(" + ");
    return `${buy} → ${get}`;
  }
  if (offer.applyTo === "all_products") return "All Products";
  if (offer.applyTo === "category") return offer.categoryName ?? "Category";
  // Product only: an offer covers all its variants (client 2026-12-20).
  return withoutRepeatedBrand(offer.productName) ?? "Product";
}

// "Omera Omera LPG Gas Cylinder" → "Omera LPG Gas Cylinder": the brand was
// put in front of a name that already starts with it.
function withoutRepeatedBrand(name: string | null) {
  return name?.replace(/^(.+?) \1\b/i, "$1") ?? null;
}

function dateWindow(value: "today" | "week" | "month" | undefined) {
  if (!value) return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  if (value === "today") end.setHours(23, 59, 59, 999);
  if (value === "week") end.setDate(end.getDate() + 7);
  if (value === "month") end.setMonth(end.getMonth() + 1);
  return { start, end };
}

async function refreshTemplateUsage(templateId: number) {
  const [summary] = await db
    .select({
      usedByCount: sql<number>`count(distinct ${retailerOffer.shopId})::int`,
      activeOffersCreated: sql<number>`count(*) filter (where ${retailerOffer.status} in ('active', 'scheduled'))::int`,
    })
    .from(retailerOffer)
    .where(eq(retailerOffer.templateId, templateId));
  await db
    .update(offerTemplate)
    .set({
      usedByCount: summary?.usedByCount ?? 0,
      activeOffersCreated: summary?.activeOffersCreated ?? 0,
      updatedAt: new Date(),
    })
    .where(eq(offerTemplate.id, templateId));
}

type ComboProduct = OfferTemplateProduct;

type ResolvedComboProduct = ComboProduct & {
  catalogVariantId: number | null;
  ownerVariantId: number | null;
  available: boolean;
};

function ownerCatalog(owner: OfferOwner) {
  return getOwnerPosCatalog({ kind: owner.kind, id: owner.id });
}

async function resolveComboProductsForOwner(
  owner: OfferOwner,
  comboProducts: ComboProduct[],
) {
  const sourceVariantIds = [
    ...new Set(
      comboProducts
        .map((product) => product.variantId)
        .filter((id): id is number => id != null),
    ),
  ];
  const [catalog, sourceVariants] = await Promise.all([
    ownerCatalog(owner),
    sourceVariantIds.length > 0
      ? db
          .select({
            variantId: productVariant.id,
            catalogVariantId: productVariant.catalogVariantId,
          })
          .from(productVariant)
          .where(inArray(productVariant.id, sourceVariantIds))
      : [],
  ]);
  return resolveTemplateProductIdentities(
    comboProducts,
    sourceVariants,
    catalog,
  );
}

function assertComboProductsAvailable(comboProducts: ResolvedComboProduct[]) {
  const unavailable = comboProducts.filter((product) => !product.available);
  if (unavailable.length > 0) {
    throw new ORPCError("BAD_REQUEST", {
      message: `This store does not carry the required variant${unavailable.length === 1 ? "" : "s"}: ${unavailable
        .map((product) => product.variantName || product.name)
        .join(", ")}`,
    });
  }
}

function snapshotComboProducts(comboProducts: ResolvedComboProduct[]) {
  return comboProducts.map(
    ({
      ownerVariantId: _ownerVariantId,
      available: _available,
      ...product
    }) => ({
      ...product,
      catalogVariantId: product.catalogVariantId ?? undefined,
    }),
  );
}

async function resolveSelection(
  owner: OfferOwner,
  input: z.infer<typeof editableOfferSchema>,
  offerType?: SupportedType,
  comboProducts: ResolvedComboProduct[] = [],
  validateComboAvailability = true,
) {
  if (offerType === "buy_x_get_y") {
    if (validateComboAvailability) {
      assertComboProductsAvailable(comboProducts);
    }
    return {
      applyTo: "all_products" as const,
      productId: null,
      variantId: null,
      productName: null,
      variantName: null,
      categoryId: null,
      categoryName: null,
    };
  }
  const catalog = await ownerCatalog(owner);
  if (input.applyTo === "product") {
    // An offer is on a product and covers all its variants (client
    // 2026-12-20); a variant sent by an older page names its product.
    const productId =
      input.productId ??
      catalog.find((row) => row.variantId === input.variantId)?.productId;
    const variant = catalog.find((row) => row.productId === productId);
    if (!variant) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Select a product from this store",
      });
    }
    return {
      productId: variant.productId,
      variantId: null,
      productName: withoutRepeatedBrand(
        `${variant.brandName ? `${variant.brandName} ` : ""}${variant.productName}`.trim(),
      ),
      variantName: null,
      categoryId: variant.categoryId,
      categoryName: variant.categoryName,
    };
  }
  if (input.applyTo === "category") {
    const row = catalog.find((item) => item.categoryId === input.categoryId);
    if (!row) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Select a category available in this store",
      });
    }
    return {
      productId: null,
      variantId: null,
      productName: null,
      variantName: null,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
    };
  }
  return {
    productId: null,
    variantId: null,
    productName: "All Products",
    variantName: null,
    categoryId: null,
    categoryName: null,
  };
}

function toEditableValues(input: z.infer<typeof editableOfferSchema>) {
  return {
    name: input.name,
    applyTo: input.applyTo,
    discountValue:
      input.discountValue == null ? null : input.discountValue.toFixed(2),
    minimumQuantity: input.minimumQuantity.toFixed(2),
    minimumOrderAmount: input.minimumOrderAmount.toFixed(2),
    maximumLimit: input.maximumLimit ?? null,
    startDate: new Date(input.startDate),
    endDate: new Date(input.endDate),
    allDay: input.allDay,
    startTime: input.allDay ? null : input.startTime,
    endTime: input.allDay ? null : input.endTime,
    targetType: input.targetType,
    targetCustomerKeys:
      input.targetType === "specific_customers" ? input.targetCustomerKeys : [],
    targetAreaIds: input.targetType === "area" ? input.targetAreaIds : [],
  };
}

async function findOwnedOffer(owner: OfferOwner, id: number) {
  const offer = await db.query.retailerOffer.findFirst({
    where: and(eq(retailerOffer.id, id), eq(retailerOffer.shopId, owner.id)),
  });
  if (!offer) {
    throw new ORPCError("NOT_FOUND", { message: "Offer not found" });
  }
  return offer;
}

export async function getOfferCreationOptions(owner: OfferOwner) {
  const [templates, catalog, assignedAreas, history] = await Promise.all([
    db
      .select()
      .from(offerTemplate)
      .where(
        and(
          eq(offerTemplate.status, "active"),
          templateAudienceCondition(owner.kind),
        ),
      )
      .orderBy(asc(offerTemplate.name)),
    ownerCatalog(owner),
    db
      .select({ id: area.id, name: area.name })
      .from(sellerAreaMapping)
      .innerJoin(area, eq(area.id, sellerAreaMapping.areaId))
      .where(
        and(
          eq(sellerAreaMapping.sellerId, owner.id),
          eq(sellerAreaMapping.isActive, true),
          eq(area.isActive, true),
        ),
      )
      .orderBy(asc(area.name)),
    db
      .select({
        templateId: retailerOffer.templateId,
        orders: sql<number>`count(${retailerOfferApplication.id})::int`,
      })
      .from(retailerOfferApplication)
      .innerJoin(
        retailerOffer,
        eq(retailerOffer.id, retailerOfferApplication.retailerOfferId),
      )
      .where(eq(retailerOffer.shopId, owner.id))
      .groupBy(retailerOffer.templateId),
  ]);
  const historicalOrders = new Map(
    history.map((item) => [item.templateId, item.orders]),
  );
  const templateVariantIds = [
    ...new Set(
      templates
        .flatMap((template) => [
          ...template.buyProducts,
          ...template.getProducts,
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
  const resolveProducts = (products: ComboProduct[]) =>
    resolveTemplateProductIdentities(products, sourceVariants, catalog);

  const eligibleTemplates = templates
    .filter((template) => availableToOwner(owner.kind, template))
    .map((template) => ({ template, type: supportedType(template) }))
    .filter(
      (entry): entry is typeof entry & { type: SupportedType } =>
        entry.type !== null,
    )
    .map(({ template, type }) => ({
      id: template.id,
      name: template.name,
      type,
      typeLabel: typeLabel(type, template.type),
      orderTotal: isOrderTotal(template.type),
      description: template.description ?? "",
      benefitType: template.benefitType,
      benefitValue: template.benefitValue,
      comboRule: template.comboRule,
      buyProducts: resolveProducts(template.buyProducts),
      getProducts: resolveProducts(template.getProducts),
      minimumQuantity:
        template.buyProducts.reduce(
          (sum, product) => sum + product.quantity,
          0,
        ) || 1,
      // The template's minimum order and reach (item 17): "Total Amount
      // Offer" = order ৳10,000+ on the whole store.
      minimumOrderAmount: Number(template.minimumOrderAmount ?? 0),
      applyOn: template.applyOn,
      maximumLimit: template.totalUsageLimit,
      startDate: template.startDate,
      endDate: template.endDate,
      expectedOrders: historicalOrders.get(template.id) ?? 0,
    }));

  const categories = [
    ...new Map(
      catalog.map((row) => [
        row.categoryId,
        { id: row.categoryId, name: row.categoryName },
      ]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));

  return {
    shop: { id: owner.id, name: owner.name },
    templates: eligibleTemplates,
    variants: catalog.map((row) => ({
      id: row.variantId,
      catalogVariantId: row.catalogVariantId,
      productId: row.productId,
      productName: row.productName,
      brandName: row.brandName,
      variantName: row.variantLabel,
      sku: row.sku,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      price: row.unitPrice,
      availableQty: row.availableQty,
      unitLabel: row.unitLabel,
    })),
    categories,
    areas: assignedAreas,
  };
}

export async function getOfferDashboard(
  owner: OfferOwner,
  input: z.infer<typeof dashboardInputSchema>,
) {
  await syncLifecycle(owner.id);
  const [allOffers, applications] = await Promise.all([
    db
      .select()
      .from(retailerOffer)
      .where(eq(retailerOffer.shopId, owner.id))
      .orderBy(desc(retailerOffer.updatedAt), desc(retailerOffer.createdAt)),
    db
      .select()
      .from(retailerOfferApplication)
      .where(eq(retailerOfferApplication.shopId, owner.id)),
  ]);
  const metrics = applicationMap(applications);
  const window = dateWindow(input?.dateRange);
  const term = input?.search?.toLocaleLowerCase();
  const filtered = allOffers.filter((offer) => {
    const status = currentStatus(offer);
    if (input?.status && status !== input.status) return false;
    if (input?.type && offer.offerType !== input.type) return false;
    if (
      term &&
      ![offer.name, offer.code, productSummary(offer)].some((value) =>
        value.toLocaleLowerCase().includes(term),
      )
    ) {
      return false;
    }
    if (
      window &&
      (offer.endDate < window.start || offer.startDate > window.end)
    ) {
      return false;
    }
    return true;
  });
  const counts = {
    total: allOffers.length,
    active: 0,
    scheduled: 0,
    expired: 0,
  };
  for (const offer of allOffers) {
    const status = currentStatus(offer);
    if (status === "active") counts.active += 1;
    if (status === "scheduled") counts.scheduled += 1;
    if (status === "expired") counts.expired += 1;
  }
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dayKey = (date: Date) => date.toISOString().slice(0, 10);
  const expiringToday = allOffers.filter(
    (offer) =>
      currentStatus(offer) === "active" &&
      dayKey(offer.endDate) === dayKey(now),
  ).length;
  const startingTomorrow = allOffers.filter(
    (offer) =>
      currentStatus(offer) === "scheduled" &&
      dayKey(offer.startDate) === dayKey(tomorrow),
  ).length;
  const lowPerformance = allOffers.filter((offer) => {
    const performance = metrics.get(offer.id);
    return (
      currentStatus(offer) === "active" &&
      now.getTime() - offer.startDate.getTime() >= 24 * 60 * 60 * 1000 &&
      (performance?.ordersApplied ?? 0) === 0
    );
  }).length;

  return {
    shop: { id: owner.id, name: owner.name },
    showing: "All Offers",
    kpis: counts,
    offers: filtered.map((offer) => ({
      id: offer.id,
      code: offer.code,
      name: offer.name,
      templateName: offer.templateSnapshot.name,
      product: productSummary(offer),
      productName: productListName(offer),
      offer: offerListLabel(offer),
      type: offer.offerType as SupportedType,
      typeLabel: typeLabel(
        offer.offerType as SupportedType,
        offer.templateSnapshot.type,
      ),
      discount: discountSummary(offer),
      orderTotal: isOrderTotal(offer.templateSnapshot.type),
      minimumOrderAmount: Number(offer.minimumOrderAmount ?? 0),
      startDate: offer.startDate,
      endDate: offer.endDate,
      status: currentStatus(offer),
    })),
    alerts: { expiringToday, lowPerformance, startingTomorrow },
  };
}

export async function getOfferDetail(owner: OfferOwner, id: number) {
  await syncLifecycle(owner.id);
  const offer = await findOwnedOffer(owner, id);
  const applications = await db
    .select()
    .from(retailerOfferApplication)
    .where(eq(retailerOfferApplication.retailerOfferId, offer.id));
  const totals = applicationMap(applications).get(offer.id) ?? {
    ordersApplied: 0,
    totalDiscount: 0,
    salesGenerated: 0,
  };
  // Offer Performance page (client 2026-12-20, item 21): averages, a
  // day-by-day trend (Bangladesh dates) and what is left of the offer.
  const dayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const trendByDay = new Map<
    string,
    { date: string; uses: number; sales: number; benefit: number }
  >();
  for (const row of applications) {
    const date = dayKey.format(row.createdAt);
    const day = trendByDay.get(date) ?? { date, uses: 0, sales: 0, benefit: 0 };
    day.uses += 1;
    day.sales += Number(row.salesAmount);
    day.benefit += Number(row.discountAmount);
    trendByDay.set(date, day);
  }
  const now = Date.now();
  const performance = {
    ...totals,
    averageOrderValue:
      totals.ordersApplied > 0
        ? Math.round((totals.salesGenerated / totals.ordersApplied) * 100) /
          100
        : 0,
    trend: [...trendByDay.values()].sort((left, right) =>
      left.date.localeCompare(right.date),
    ),
    usageLimit: offer.maximumLimit,
    remainingUsage:
      offer.maximumLimit == null
        ? null
        : Math.max(0, offer.maximumLimit - totals.ordersApplied),
    remainingDays: Math.max(
      0,
      Math.ceil((offer.endDate.getTime() - now) / 86_400_000),
    ),
  };
  return {
    ...offer,
    status: currentStatus(offer),
    typeLabel: typeLabel(
      offer.offerType as SupportedType,
      offer.templateSnapshot.type,
    ),
    orderTotal: isOrderTotal(offer.templateSnapshot.type),
    product: productSummary(offer),
    discount: discountSummary(offer),
    applicableTo:
      offer.targetType === "all_customers"
        ? "All Customers"
        : offer.targetType === "specific_customers"
          ? "Specific Customers"
          : "Area Based",
    performance,
  };
}

export async function createOffer(
  owner: OfferOwner,
  rawInput: z.infer<typeof createOfferInputSchema>,
) {
  let input = rawInput;
  const template = await db.query.offerTemplate.findFirst({
    where: and(
      eq(offerTemplate.id, input.templateId),
      eq(offerTemplate.status, "active"),
      templateAudienceCondition(owner.kind),
    ),
  });
  const audience = owner.kind === "shop" ? "retailer" : "wholesaler";
  if (!template) {
    throw new ORPCError("NOT_FOUND", {
      message: `Active ${audience} template not found`,
    });
  }
  if (!availableToOwner(owner.kind, template)) {
    throw new ORPCError("BAD_REQUEST", {
      message: `This template is not available for a ${audience}`,
    });
  }
  const offerType = supportedType(template);
  if (!offerType) {
    throw new ORPCError("BAD_REQUEST", {
      message: `This template is not supported for ${audience} offers`,
    });
  }
  if (isOrderTotal(template.type)) input = orderTotalInput(input);
  assertDiscountValue(offerType, input.discountValue);
  const resolvedComboProducts =
    offerType === "buy_x_get_y"
      ? await resolveComboProductsForOwner(owner, [
          ...template.buyProducts,
          ...template.getProducts,
        ])
      : [];
  const resolvedBuyProducts = resolvedComboProducts.slice(
    0,
    template.buyProducts.length,
  );
  const resolvedGetProducts = resolvedComboProducts.slice(
    template.buyProducts.length,
  );
  const selection = await resolveSelection(
    owner,
    input,
    offerType,
    resolvedComboProducts,
    input.activation === "activate",
  );
  const now = new Date();
  const status =
    input.activation === "draft"
      ? "draft"
      : new Date(input.startDate) > now
        ? "scheduled"
        : "active";
  const [created] = await db
    .insert(retailerOffer)
    .values({
      code: offerCode(),
      shopId: owner.id,
      templateId: template.id,
      templateSnapshot: {
        code: template.code,
        name: template.name,
        description: template.description,
        type: template.type,
        comboRule: template.comboRule,
        buyProducts:
          offerType === "buy_x_get_y"
            ? snapshotComboProducts(resolvedBuyProducts)
            : template.buyProducts,
        getProducts:
          offerType === "buy_x_get_y"
            ? snapshotComboProducts(resolvedGetProducts)
            : template.getProducts,
        benefitType: template.benefitType,
        benefitValue: template.benefitValue,
        maxUsePerOrder: template.maxUsePerOrder,
      },
      offerType,
      discountType:
        offerType === "percentage"
          ? "percentage"
          : offerType === "flat"
            ? "fixed"
            : template.benefitType,
      ...toEditableValues(input),
      ...selection,
      status,
    })
    .returning();
  if (!created) {
    throw new ORPCError("INTERNAL_SERVER_ERROR", {
      message: "Offer could not be created",
    });
  }
  await refreshTemplateUsage(template.id);
  return { message: "Offer saved", offer: created };
}

export async function updateOffer(
  owner: OfferOwner,
  input: z.infer<typeof updateOfferInputSchema>,
) {
  const existing = await findOwnedOffer(owner, input.id);
  if (isOrderTotal(existing.templateSnapshot.type)) {
    input = { ...input, data: orderTotalInput(input.data) };
  }
  assertDiscountValue(
    existing.offerType as SupportedType,
    input.data.discountValue,
  );
  const resolvedComboProducts =
    existing.offerType === "buy_x_get_y"
      ? await resolveComboProductsForOwner(owner, [
          ...existing.templateSnapshot.buyProducts,
          ...existing.templateSnapshot.getProducts,
        ])
      : [];
  const selection = await resolveSelection(
    owner,
    input.data,
    existing.offerType as SupportedType,
    resolvedComboProducts,
    existing.status !== "draft",
  );
  const [updated] = await db
    .update(retailerOffer)
    .set({
      ...toEditableValues(input.data),
      ...selection,
      status:
        existing.status === "draft"
          ? "draft"
          : new Date(input.data.startDate) > new Date()
            ? "scheduled"
            : "active",
      updatedAt: new Date(),
    })
    .where(
      and(eq(retailerOffer.id, input.id), eq(retailerOffer.shopId, owner.id)),
    )
    .returning();
  return { message: "Offer updated", offer: updated };
}

export async function setOfferAction(
  owner: OfferOwner,
  input: z.infer<typeof offerActionInputSchema>,
) {
  const existing = await findOwnedOffer(owner, input.id);
  if (input.action === "activate" && existing.endDate <= new Date()) {
    throw new ORPCError("BAD_REQUEST", {
      message: "An expired offer cannot be activated",
    });
  }
  if (input.action === "activate" && existing.offerType === "buy_x_get_y") {
    assertComboProductsAvailable(
      await resolveComboProductsForOwner(owner, [
        ...existing.templateSnapshot.buyProducts,
        ...existing.templateSnapshot.getProducts,
      ]),
    );
  }
  const now = new Date();
  const status =
    input.action === "activate"
      ? existing.startDate > now
        ? "scheduled"
        : "active"
      : "draft";
  const [updated] = await db
    .update(retailerOffer)
    .set({
      status,
      pausedAt: input.action === "pause" ? now : null,
      deactivatedAt: input.action === "deactivate" ? now : null,
      updatedAt: now,
    })
    .where(
      and(eq(retailerOffer.id, input.id), eq(retailerOffer.shopId, owner.id)),
    )
    .returning();
  await refreshTemplateUsage(existing.templateId);
  return { message: "Offer status updated", offer: updated };
}
