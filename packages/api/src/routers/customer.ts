/**
 * Customer-facing ORPC Router
 *
 * Contains all queries and mutations for the B2C marketplace customer view.
 * - No admin, dealer, shop owner, inventory write, ledger, or analytics logic
 * - Canonical catalog variants for public reference products
 * - Read-only access to stock and pricing
 * - Location-based filtering where applicable
 */

import {
  isPhoneAuthEmail,
  normalizeBangladeshPhoneNumber,
} from "@bikalpo-project/auth/phone-identity";
import { db } from "@bikalpo-project/db";
import { isWarehouseCylinderExchangeAvailable } from "@bikalpo-project/db/fulfillment";
import {
  account,
  address,
  announcement,
  area,
  brand,
  brandUpdate,
  cart,
  cartItem,
  category,
  checkoutPromotion,
  checkoutPromotionRedemption,
  checkoutSetting,
  comboOffer,
  coreProductIdentity,
  customerHomeTab,
  customerHomeTabProduct,
  deliveryGroup,
  deliveryGroupInvoice,
  estimate,
  inventory,
  invoice,
  itemRequest,
  offer,
  openOrderBid,
  openOrderBidItem,
  order,
  orderItem,
  payment,
  product,
  productReview,
  productType,
  productVariant,
  productVariantPrice,
  savedItem,
  retailerOfferApplication,
  sellerApplication,
  shopFollower,
  subCategory,
  supportTicket,
  supportTicketReply,
  user,
  userProfile,
} from "@bikalpo-project/db/schema";
import {
  resolveVariantOperations,
  resolveVariantOption,
} from "@bikalpo-project/db/variant-definition";
import { ORPCError } from "@orpc/server";
import {
  and,
  asc,
  avg,
  count,
  countDistinct,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  type SQL,
  sql,
  sum,
} from "drizzle-orm";
import { z } from "zod";

import {
  adminProcedure,
  consumerProcedure,
  protectedProcedure,
  publicProcedure,
} from "../index";
import {
  assertCheckoutQuoteMatches,
  buildCheckoutQuote,
  type CheckoutPromotionRecord,
  normalizePromotionCode,
} from "../services/checkout-quote";
import {
  computeOrderAreaFields,
  findAreasForPoint,
  findSellersNearPoint,
} from "../services/location-service";
import {
  getOpenOrderStage,
  isOpenOrderFulfillmentStatus,
  noRetailerMessage,
  resolveCartTransition,
  sortComparableOffers,
} from "../services/open-order-domain";
import {
  acceptOpenOrderOffer,
  type CartItemForOpenOrder,
  cancelOpenOrder,
  createOffersForOrder,
  findEligibleSellers,
  OFFER_WINDOW_SECONDS,
  reconcileOpenOrder,
  SELECTION_WINDOW_SECONDS,
} from "../services/open-order-matching";
import { consumerNumber } from "../services/consumer-number";
import { estimateReference } from "../services/estimate-reference";
import { nextOrderNumber } from "../services/order-id";
import {
  checkoutPaymentMethodSchema,
  checkoutPaymentProvider,
  checkoutPaymentReferenceSchema,
  orderPaymentMethod,
} from "../services/checkout-payment";
import { canPayOpenOrder, payOpenOrder } from "../services/open-order-payment";
import { checkSellerCart, findSeller } from "../services/seller-cart-check";
import { buyerPaymentReference } from "./helpers/buyer-payment-reference";
import { assertCheckoutPaymentSelectionAllowed } from "../services/checkout-domain";
import { getProductDeliveryCost } from "../services/product-delivery-cost";
import {
  PROFILE_ADDRESS_LABELS,
  pickProfileAddresses,
} from "../services/profile-addresses";
import { resolveRetailerCylinderSale } from "../services/retailer-cylinder-sale";
import {
  evaluateRetailerOffer,
  getStoreOfferPrices,
  getStoreOffers,
} from "../services/retailer-offer-engine";
import { buildStoreProductDetail } from "../services/retailer-store-product-detail";
import { sellerCodes } from "./customer-pages";
import { globalCatalogOnly } from "./helpers/catalog-owner";
import { buildConsumerOrderJourney } from "./helpers/consumer-order-journey";
import {
  convertEstimateToB2bOrder,
  estimateOrderAcceptSchema,
} from "./helpers/estimate-order-conversion";
import { ESTIMATE_LINE_WITH, toEstimateLine } from "./helpers/estimate-lines";
import {
  receiverVisibleCondition,
  rejectReceivedEstimate,
} from "./helpers/estimate-receiver";
import {
  orderLineSize,
  PRODUCT_CODE_RELATIONS,
  type SaleModeProductCodes,
  saleModeProductCodes,
} from "./helpers/product-codes";
import { isSellableRetailerInventory } from "./helpers/retailer-inventory-sellability";
import {
  collectAvailableRetailerBrands,
  isAvailableRetailerStock,
} from "./helpers/retailer-stock-availability";
import {
  getReferenceCylinderPricing,
  getReferenceProductEffectivePrice,
  getReferenceSellerKey,
  getReferenceVariantUnitPrice,
  isAdminReferenceProductComplete,
  isOpenOrderReferenceSelectionEligible,
  referenceProductCanExchange,
  sortReferenceProducts,
} from "./helpers/reference-product-catalog";
import {
  type CustomerCartLineSnapshot,
  getCustomerOrderLineDecision,
  getRetailerCartDecision,
  isSameCustomerCartSnapshot,
  type RetailerCartInventorySnapshot,
  type RetailerOrderRules,
  resolveCustomerCartSource,
  retailerCylinderExchangeAvailable,
  retailerOrderQuantity,
  retailerOrderRules,
} from "./helpers/retailer-cart-inventory";
import {
  createRetailerOrderStockWriter,
  deductRetailerOrderStock,
  RetailerOrderStockError,
  restoreRetailerOrderStock,
} from "./helpers/retailer-order-stock";
import {
  buildRetailerStorefrontFacets,
  filterAndSortRetailerStorefrontProducts,
  retailerStorefrontSortValues,
} from "./helpers/retailer-storefront-catalog";
import {
  type ShopCardProfile,
  shopCardProfilesQuery,
} from "./helpers/shop-card-profile";
import {
  shopDistanceKm,
  shopSellsCategory,
  shopTextMatches,
} from "./helpers/shop-search";

// ────────────────────────────────────────────────────────────────
// Shared Zod Schemas
// ────────────────────────────────────────────────────────────────

const productFiltersSchema = z.object({
  category: z.string().optional().nullable(),
  subcategory: z.string().optional().nullable(),
  brand: z.string().optional().nullable(),
  minPrice: z.string().optional().nullable(),
  maxPrice: z.string().optional().nullable(),
  inStock: z.string().optional().nullable(),
  search: z.string().optional().nullable(),
  sort: z.string().optional().nullable(),
  page: z.string().optional().default("1"),
  limit: z.string().optional().default("12"),
});

const webViewProductDetailSchema = z
  .object({
    id: z.number().int().optional(),
    slug: z.string().optional(),
  })
  .refine((input) => input.id != null || !!input.slug?.trim(), {
    message: "Product id or slug is required",
  });

const shippingInfoSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(1),
  email: z.string().optional(),
  address: z.string().min(1),
  // The checkout no longer asks for a city (client 2026-12-21); the map pin
  // fills it in when there is one.
  city: z.string().default(""),
  area: z.string().optional(),
  postalCode: z.string().optional(),
  customerNote: z.string().optional(),
  lat: z.string().optional(),
  lng: z.string().optional(),
});

const checkoutSelectionSchema = z.object({
  deliveryMode: z.enum(["self_pickup", "courier"]).default("courier"),
  paymentPlan: z.enum(["pay_now", "partial", "pay_later"]).default("pay_later"),
  partialAmount: z.coerce.number().positive().optional(),
  promotionCode: z.string().trim().max(40).optional(),
});

const checkoutSubmissionSchema = checkoutSelectionSchema.extend({
  quoteVersion: z.string().min(10).max(80).optional(),
  quoteExpiresAt: z.coerce.date().optional(),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
  paymentReference: checkoutPaymentReferenceSchema,
  invoiceContact: z
    .object({
      name: z.string().trim().min(1).max(150),
      phone: z.string().trim().min(5).max(30),
      email: z.string().trim().email().optional().or(z.literal("")),
    })
    .optional(),
});

async function loadConsumerOrderJourney(orderData: typeof order.$inferSelect) {
  const orderInvoices = await db.query.invoice.findMany({
    where: eq(invoice.orderId, orderData.id),
    columns: {
      id: true,
      invoiceNumber: true,
      createdAt: true,
      deliveryStatus: true,
      fulfillmentMode: true,
      completionOtp: true,
      completionOtpVerifiedAt: true,
      deliveredAt: true,
    },
    orderBy: [asc(invoice.createdAt)],
  });

  const invoiceIds = orderInvoices.map((entry) => entry.id);
  const deliveryLinks = invoiceIds.length
    ? await db
        .select({
          invoiceId: deliveryGroupInvoice.invoiceId,
          groupStatus: deliveryGroup.status,
          invoiceStatus: deliveryGroupInvoice.status,
          assignedAt: deliveryGroup.assignedAt,
          startedAt: deliveryGroup.startedAt,
          deliveredAt: deliveryGroupInvoice.deliveredAt,
          deliveryOtp: deliveryGroupInvoice.deliveryOtp,
        })
        .from(deliveryGroupInvoice)
        .innerJoin(
          deliveryGroup,
          eq(deliveryGroupInvoice.groupId, deliveryGroup.id),
        )
        .where(inArray(deliveryGroupInvoice.invoiceId, invoiceIds))
    : [];

  const shopProfile = orderData.shopId
    ? await db.query.user.findFirst({
        where: eq(user.id, orderData.shopId),
        columns: {
          shopName: true,
          name: true,
          phoneNumber: true,
          shopAddress: true,
          shopSlug: true,
        },
      })
    : null;

  const journey = buildConsumerOrderJourney({
    order: orderData,
    invoices: orderInvoices,
    deliveryLinks,
    pickupLocation: shopProfile?.shopAddress
      ? {
          name: shopProfile.shopName || shopProfile.name,
          address: shopProfile.shopAddress,
          phone: shopProfile.phoneNumber,
        }
      : null,
  });
  return {
    ...journey,
    /** The shop that sells the order. */
    store: shopProfile
      ? {
          name: shopProfile.shopName || shopProfile.name,
          phone: shopProfile.phoneNumber,
          slug: shopProfile.shopSlug,
        }
      : null,
  };
}

type RetailerCartInventoryKey = {
  shopId: string;
  productId: number;
  variantId: number;
};

type CustomerDbTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];
type CustomerDbClient = typeof db | CustomerDbTransaction;

type ReferenceVariantPriceSource = {
  price: string;
  productId: number;
  sourceVariantPriceId?: number | null;
  sourceVariantOptionId?: number | null;
};

async function getReferenceVariantPricesByProduct(
  variants: ReferenceVariantPriceSource[],
  database: CustomerDbClient = db,
) {
  const pricesByProduct = new Map<
    number,
    Array<{
      consumerPrice: string;
      id: number;
      isActive: boolean;
      variantOptionId: number | null;
    }>
  >();
  const productIds = [...new Set(variants.map((variant) => variant.productId))];
  if (productIds.length === 0) return pricesByProduct;

  const priceRows = await database
    .select({
      consumerPrice: productVariantPrice.consumerPrice,
      id: productVariantPrice.id,
      isActive: productVariantPrice.isActive,
      productId: productVariantPrice.productId,
      variantOptionId: productVariantPrice.variantOptionId,
    })
    .from(productVariantPrice)
    .where(
      and(
        inArray(productVariantPrice.productId, productIds),
        eq(productVariantPrice.isActive, true),
      ),
    );

  for (const row of priceRows) {
    const prices = pricesByProduct.get(row.productId) ?? [];
    prices.push(row);
    pricesByProduct.set(row.productId, prices);
  }

  return pricesByProduct;
}

function getCanonicalReferenceVariantPrice(
  variant: ReferenceVariantPriceSource,
  pricesByProduct: Awaited<
    ReturnType<typeof getReferenceVariantPricesByProduct>
  >,
) {
  return getReferenceVariantUnitPrice(
    variant,
    pricesByProduct.get(variant.productId) ?? [],
  );
}

function getRetailerCartInventoryKey({
  shopId,
  productId,
  variantId,
}: RetailerCartInventoryKey) {
  return `${shopId}:${productId}:${variantId}`;
}

async function getRetailerCartInventorySnapshots(
  requestedItems: RetailerCartInventoryKey[],
  database: CustomerDbClient = db,
) {
  const snapshots = new Map<string, RetailerCartInventorySnapshot>();
  if (requestedItems.length === 0) return snapshots;

  const shopIds = [...new Set(requestedItems.map((item) => item.shopId))];
  const variantIds = [...new Set(requestedItems.map((item) => item.variantId))];
  const rows = await database
    .select({
      shopId: inventory.ownerId,
      productId: productVariant.productId,
      variantId: inventory.variantId,
      variantIsActive: productVariant.isActive,
      productStatus: product.status,
      productVisibility: product.visibility,
      referenceProductInStock: product.inStock,
      availableQty: inventory.availableQty,
      retailPrice: inventory.retailPrice,
      orderMin: productVariant.orderMin,
      orderMax: productVariant.orderMax,
      orderIncrement: productVariant.orderIncrement,
      exchangeEnabled: productVariant.exchangeEnabled,
      exchangeCreditAmount: productVariant.exchangeCreditAmount,
      isReturnablePack: product.isReturnablePack,
      typeFamily: productType.family,
      typeName: productType.name,
      typeSlug: productType.slug,
    })
    .from(inventory)
    .innerJoin(productVariant, eq(productVariant.id, inventory.variantId))
    .innerJoin(product, eq(product.id, productVariant.productId))
    .leftJoin(category, eq(category.id, product.categoryId))
    .leftJoin(productType, eq(productType.id, category.typeId))
    .innerJoin(user, eq(user.id, inventory.ownerId))
    .where(
      and(
        eq(inventory.ownerType, "shop"),
        inArray(inventory.ownerId, shopIds),
        inArray(inventory.variantId, variantIds),
        eq(user.role, "shop_owner"),
        eq(user.sellerStatus, "approved"),
      ),
    );

  const requestedKeys = new Set(
    requestedItems.map(getRetailerCartInventoryKey),
  );
  for (const row of rows) {
    const key = getRetailerCartInventoryKey(row);
    if (requestedKeys.has(key)) {
      snapshots.set(key, {
        ...row,
        isReturnablePack: Boolean(row.isReturnablePack),
        typeFamily: row.typeFamily ?? null,
        typeName: row.typeName ?? null,
        typeSlug: row.typeSlug ?? null,
      });
    }
  }

  return snapshots;
}

/**
 * A line keeps its place when its quantity, size or type changes; only a newly
 * added product goes on top (user 2026-12-23). Without an order Postgres moves
 * an updated row.
 */
const NEWEST_CART_LINE_FIRST = desc(cartItem.id);

type CartSizeOption = {
  variantId: number;
  label: string;
  productCodes: SaleModeProductCodes;
  /** The New price; Exchange takes the credit off it. */
  price: number;
  exchangeEnabled: boolean;
  exchangeCreditAmount: number;
  orderRules: RetailerOrderRules | null;
};

/**
 * The sizes a cart line can switch to, keyed "shopId:productId" ("open" for
 * an open order): what the retailer sells of that product, or its orderable
 * catalog sizes.
 */
async function getCartSizeOptions(
  items: Array<{ shopId: string | null; productId: number }>,
) {
  const options = new Map<string, CartSizeOption[]>();
  const productIds = [...new Set(items.map((item) => item.productId))];
  if (productIds.length === 0) return options;
  const variants = await db.query.productVariant.findMany({
    where: and(
      inArray(productVariant.productId, productIds),
      eq(productVariant.isActive, true),
    ),
    with: {
      sourceVariantOption: true,
      catalogVariant: true,
      product: { with: PRODUCT_CODE_RELATIONS },
    },
    orderBy: [asc(productVariant.sortOrder), asc(productVariant.id)],
  });
  const retailerKeys = items.flatMap((item) =>
    item.shopId
      ? variants
          .filter((variant) => variant.productId === item.productId)
          .map((variant) => ({
            shopId: item.shopId!,
            productId: item.productId,
            variantId: variant.id,
          }))
      : [],
  );
  const [snapshots, referencePrices] = await Promise.all([
    getRetailerCartInventorySnapshots(retailerKeys),
    getReferenceVariantPricesByProduct(
      items.some((item) => !item.shopId) ? variants : [],
    ),
  ]);
  const snapshotOf = (shopId: string, productId: number, variantId: number) =>
    snapshots.get(getRetailerCartInventoryKey({ shopId, productId, variantId }));
  for (const item of items) {
    const key = `${item.shopId ?? "open"}:${item.productId}`;
    if (options.has(key)) continue;
    options.set(
      key,
      variants
        .filter((variant) => {
          if (variant.productId !== item.productId) return false;
          if (!item.shopId) {
            return isOpenOrderReferenceSelectionEligible({
              product: variant.product,
              variant,
            });
          }
          return isSellableRetailerInventory(
            snapshotOf(item.shopId, item.productId, variant.id),
            { shopId: item.shopId, productId: item.productId },
          );
        })
        .map((variant) => {
          const snapshot = item.shopId
            ? snapshotOf(item.shopId, item.productId, variant.id)
            : undefined;
          const exchangeEnabled = item.shopId
            ? retailerCylinderExchangeAvailable(snapshot)
            : Boolean(variant.exchangeEnabled);
          return {
            variantId: variant.id,
            label: orderLineSize({ variant }) ?? variant.unitLabel,
            productCodes: saleModeProductCodes({
              product: variant.product,
              variant,
            }),
            price: Number(
              item.shopId
                ? snapshot?.retailPrice
                : getCanonicalReferenceVariantPrice(variant, referencePrices),
            ),
            exchangeEnabled,
            exchangeCreditAmount: exchangeEnabled
              ? Number(variant.exchangeCreditAmount ?? 0)
              : 0,
            orderRules: snapshot ? retailerOrderRules(snapshot) : null,
          };
        }),
    );
  }
  return options;
}

async function getRetailerCartInventorySnapshot(
  requestedItem: RetailerCartInventoryKey,
  database: CustomerDbClient = db,
) {
  const snapshots = await getRetailerCartInventorySnapshots(
    [requestedItem],
    database,
  );
  return snapshots.get(getRetailerCartInventoryKey(requestedItem)) ?? null;
}

/** The buyer's cart as the shared cart line shows it, newest line first. */
async function loadCustomerCart(userId: string) {
  const userCart = await db.query.cart.findFirst({
    where: eq(cart.userId, userId),
    with: {
      items: {
        orderBy: NEWEST_CART_LINE_FIRST,
        with: {
          product: {
            columns: {
              id: true,
              name: true,
              slug: true,
              image: true,
              size: true,
              price: true,
              inStock: true,
            },
            with: {
              category: { columns: { slug: true } },
              ...PRODUCT_CODE_RELATIONS,
            },
          },
          variant: {
            with: { sourceVariantOption: true },
            columns: {
              id: true,
              unitLabel: true,
              price: true,
              weightKg: true,
              sku: true,
              brandId: true,
              exchangeEnabled: true,
              exchangeCreditAmount: true,
              productId: true,
              sourceVariantOptionId: true,
              sourceVariantPriceId: true,
            },
          },
        },
      },
    },
  });

  if (!userCart) {
    return {
      mode: null,
      directShopId: null,
      items: [],
      totalItems: 0,
      totalPrice: 0,
    };
  }

  // Resolve shop names for B2C items
  const shopIds = [
    ...new Set(
      userCart.items
        .map((i) => i.shopId)
        .filter((id): id is string => !!id),
    ),
  ];
  const shopMap = new Map<
    string,
    { name: string; shopSlug: string | null }
  >();
  if (shopIds.length > 0) {
    const shops = await db
      .select({
        id: user.id,
        shopName: user.shopName,
        name: user.name,
        shopSlug: user.shopSlug,
      })
      .from(user)
      .where(inArray(user.id, shopIds));
    for (const s of shops) {
      shopMap.set(s.id, {
        name: s.shopName || s.name,
        shopSlug: s.shopSlug,
      });
    }
  }
  const [shopCodes, sizeOptions] = await Promise.all([
    sellerCodes(shopIds),
    getCartSizeOptions(userCart.items),
  ]);

  const retailerInventoryByKey = await getRetailerCartInventorySnapshots(
    userCart.items.flatMap((item) =>
      item.shopId && item.variantId
        ? [
            {
              shopId: item.shopId,
              productId: item.productId,
              variantId: item.variantId,
            },
          ]
        : [],
    ),
  );
  const referencePricesByProduct = await getReferenceVariantPricesByProduct(
    userCart.items.flatMap((item) =>
      !item.shopId && item.variant ? [item.variant] : [],
    ),
  );

  const items = userCart.items.map((item) => {
    const variant = item.variant;
    const retailerInventory =
      item.shopId && item.variantId
        ? retailerInventoryByKey.get(
            getRetailerCartInventoryKey({
              shopId: item.shopId,
              productId: item.productId,
              variantId: item.variantId,
            }),
          )
        : undefined;
    const retailerDecision =
      item.shopId && item.variantId
        ? getRetailerCartDecision(retailerInventory, {
            shopId: item.shopId,
            productId: item.productId,
            variantId: item.variantId,
            requestedQuantity: item.quantity,
            existingQuantity: 0,
          })
        : null;
    // Use variant-specific data when available
    const displayName = variant
      ? `${item.product.name} — ${variant.unitLabel}`
      : item.product.name;
    const displaySize = variant ? variant.unitLabel : item.product.size;
    const referenceUnitPrice = variant
      ? Number(
          getCanonicalReferenceVariantPrice(
            variant,
            referencePricesByProduct,
          ),
        )
      : Number(item.product.price);
    const currentPrice = item.shopId
      ? Number(retailerInventory?.retailPrice ?? item.price)
      : referenceUnitPrice;
    const listedPrice = currentPrice;
    const exchangeEnabled = item.shopId
      ? retailerCylinderExchangeAvailable(retailerInventory)
      : Boolean(variant?.exchangeEnabled);
    const exchangeCreditAmount = exchangeEnabled
      ? Number(variant?.exchangeCreditAmount ?? 0)
      : 0;
    const cylinderSelectionValid =
      item.cylinderSaleMode !== "exchange" || exchangeEnabled;
    const effectivePrice =
      item.cylinderSaleMode === "exchange" && exchangeEnabled
        ? Math.max(0, listedPrice - exchangeCreditAmount)
        : listedPrice;

    return {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      name: displayName,
      slug: item.product.slug,
      categorySlug: item.product.category?.slug,
      image: item.product.image,
      size: displaySize,
      // The client's cart line (Check out.pdf 2026-12-21): the product
      // name alone, its ID, and its size as a dropdown.
      productName: item.product.name,
      productCodes: saleModeProductCodes({ product: item.product, variant }),
      sizeLabel: variant
        ? (orderLineSize({ variant }) ?? variant.unitLabel)
        : item.product.size,
      sizeOptions:
        sizeOptions.get(`${item.shopId ?? "open"}:${item.productId}`) ?? [],
      price: effectivePrice,
      currentPrice,
      quantity: item.quantity,
      orderRules: retailerInventory
        ? retailerOrderRules(retailerInventory)
        : null,
      inStock: item.shopId
        ? retailerDecision?.ok === true
        : item.product.inStock,
      shopId: item.shopId,
      shopName: item.shopId ? shopMap.get(item.shopId)?.name || null : null,
      shopCode: item.shopId ? (shopCodes.get(item.shopId) ?? null) : null,
      shopSlug: item.shopId
        ? shopMap.get(item.shopId)?.shopSlug || null
        : null,
      cylinderSale:
        variant &&
        (item.product.category?.slug === "lpg" || exchangeEnabled)
          ? {
              exchangeEnabled,
              mode: item.cylinderSaleMode,
              defaultMode: exchangeEnabled
                ? ("exchange" as const)
                : ("new" as const),
              exchangeCreditAmount,
              newUnitPrice: listedPrice,
              effectiveUnitPrice: effectivePrice,
              expectedReturnQty:
                item.cylinderSaleMode === "exchange" && exchangeEnabled
                  ? item.quantity
                  : 0,
              selectionValid: cylinderSelectionValid,
            }
          : null,
    };
  });

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalPrice = items.reduce(
    (sum, i) => sum + i.price * i.quantity,
    0,
  );

  return {
    mode: userCart.mode,
    directShopId: userCart.directShopId,
    items,
    totalItems,
    totalPrice,
  };
}

function savedItemIdentityWhere(input: {
  consumerId: string;
  productId: number;
  variantId: number | null;
  shopId: string | null;
  cylinderSaleMode: "new" | "exchange";
}) {
  return and(
    eq(savedItem.consumerId, input.consumerId),
    eq(savedItem.productId, input.productId),
    input.variantId == null
      ? isNull(savedItem.variantId)
      : eq(savedItem.variantId, input.variantId),
    input.shopId == null
      ? isNull(savedItem.shopId)
      : eq(savedItem.shopId, input.shopId),
    eq(savedItem.cylinderSaleMode, input.cylinderSaleMode),
  );
}

/** The consumer's saved products, newest first, priced as the cart prices them. */
async function loadSavedItems(consumerId: string) {
  const rows = await db.query.savedItem.findMany({
    where: eq(savedItem.consumerId, consumerId),
    orderBy: [desc(savedItem.createdAt), desc(savedItem.id)],
    with: {
      product: {
        columns: {
          id: true,
          name: true,
          slug: true,
          image: true,
          size: true,
          price: true,
          inStock: true,
        },
        with: {
          category: { columns: { slug: true } },
          ...PRODUCT_CODE_RELATIONS,
        },
      },
      variant: {
        with: { sourceVariantOption: true },
        columns: {
          id: true,
          unitLabel: true,
          price: true,
          brandId: true,
          exchangeEnabled: true,
          exchangeCreditAmount: true,
          productId: true,
          sourceVariantOptionId: true,
          sourceVariantPriceId: true,
          orderMin: true,
          orderMax: true,
          orderIncrement: true,
        },
      },
    },
  });

  const shopIds = [
    ...new Set(
      rows.map((item) => item.shopId).filter((id): id is string => !!id),
    ),
  ];
  const shopMap = new Map<
    string,
    { name: string; shopSlug: string | null }
  >();
  if (shopIds.length > 0) {
    const shops = await db
      .select({
        id: user.id,
        shopName: user.shopName,
        name: user.name,
        shopSlug: user.shopSlug,
      })
      .from(user)
      .where(inArray(user.id, shopIds));
    for (const shop of shops) {
      shopMap.set(shop.id, {
        name: shop.shopName || shop.name,
        shopSlug: shop.shopSlug,
      });
    }
  }

  const [
    shopCodes,
    retailerInventoryByKey,
    referencePricesByProduct,
    sizeOptions,
  ] = await Promise.all([
    sellerCodes(shopIds),
    getRetailerCartInventorySnapshots(
      rows.flatMap((item) =>
        item.shopId && item.variantId
          ? [
              {
                shopId: item.shopId,
                productId: item.productId,
                variantId: item.variantId,
              },
            ]
          : [],
      ),
    ),
    getReferenceVariantPricesByProduct(
      rows.flatMap((item) =>
        !item.shopId && item.variant ? [item.variant] : [],
      ),
    ),
    getCartSizeOptions(rows),
  ]);

  const items = rows.map((item) => {
    const variant = item.variant;
    const retailerInventory =
      item.shopId && item.variantId
        ? retailerInventoryByKey.get(
            getRetailerCartInventoryKey({
              shopId: item.shopId,
              productId: item.productId,
              variantId: item.variantId,
            }),
          )
        : undefined;
    const retailerDecision =
      item.shopId && item.variantId
        ? getRetailerCartDecision(retailerInventory, {
            shopId: item.shopId,
            productId: item.productId,
            variantId: item.variantId,
            requestedQuantity: item.quantity,
            existingQuantity: 0,
          })
        : null;
    const displaySize = variant
      ? (orderLineSize({ variant }) ?? variant.unitLabel)
      : item.product.size;
    const referenceUnitPrice = variant
      ? Number(
          getCanonicalReferenceVariantPrice(
            variant,
            referencePricesByProduct,
          ),
        )
      : Number(item.product.price);
    const listedPrice = item.shopId
      ? Number(retailerInventory?.retailPrice ?? variant?.price ?? item.product.price)
      : referenceUnitPrice;
    const exchangeEnabled = item.shopId
      ? retailerCylinderExchangeAvailable(retailerInventory)
      : Boolean(variant?.exchangeEnabled);
    const exchangeCreditAmount = exchangeEnabled
      ? Number(variant?.exchangeCreditAmount ?? 0)
      : 0;
    const effectivePrice =
      item.cylinderSaleMode === "exchange" && exchangeEnabled
        ? Math.max(0, listedPrice - exchangeCreditAmount)
        : listedPrice;
    const productCodes = saleModeProductCodes({
      product: item.product,
      variant,
    });
    const saleMode =
      variant &&
      (item.product.category?.slug === "lpg" || exchangeEnabled)
        ? item.cylinderSaleMode
        : null;

    return {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      productName: item.product.name,
      slug: item.product.slug,
      categorySlug: item.product.category?.slug ?? null,
      image: item.product.image,
      size: displaySize,
      sizeOptions:
        sizeOptions.get(`${item.shopId ?? "open"}:${item.productId}`) ?? [],
      productCode:
        item.cylinderSaleMode === "exchange"
          ? productCodes.exchange
          : productCodes.new,
      price: effectivePrice,
      quantity: item.quantity,
      orderMin: variant ? Number(variant.orderMin) || 1 : 1,
      orderMax: variant?.orderMax ? Number(variant.orderMax) : null,
      orderIncrement: variant ? Number(variant.orderIncrement) || 1 : 1,
      inStock: item.shopId
        ? retailerDecision?.ok === true
        : item.product.inStock,
      shopId: item.shopId,
      shopName: item.shopId ? shopMap.get(item.shopId)?.name || null : null,
      shopCode: item.shopId ? (shopCodes.get(item.shopId) ?? null) : null,
      shopSlug: item.shopId
        ? shopMap.get(item.shopId)?.shopSlug || null
        : null,
      cylinderSaleMode: item.cylinderSaleMode,
      saleMode,
      canExchange: exchangeEnabled,
      purchaseMode: item.shopId ? ("direct" as const) : ("open_order" as const),
      createdAt: item.createdAt,
    };
  });

  return { items };
}

async function assertSavedItemSelection(input: {
  productId: number;
  variantId?: number;
  shopId?: string;
}) {
  const productData = await db.query.product.findFirst({
    where: eq(product.id, input.productId),
    columns: {
      id: true,
      status: true,
      visibility: true,
      creatorSource: true,
      createdById: true,
      scheduledAt: true,
    },
  });
  if (!productData) {
    throw new ORPCError("NOT_FOUND", { message: "Product not found" });
  }

  if (input.shopId) {
    if (
      productData.creatorSource !== "shop" ||
      productData.createdById !== input.shopId ||
      productData.status !== "active" ||
      productData.visibility !== "public" ||
      (productData.scheduledAt != null && productData.scheduledAt > new Date())
    ) {
      throw new ORPCError("BAD_REQUEST", {
        message: "This product does not belong to the selected retailer.",
      });
    }
  }

  if (input.variantId) {
    const variant = await db.query.productVariant.findFirst({
      where: and(
        eq(productVariant.id, input.variantId),
        eq(productVariant.productId, input.productId),
        eq(productVariant.isActive, true),
      ),
      columns: { id: true },
    });
    if (!variant) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Choose a size before saving this product.",
      });
    }
  }
}

type CartLineInput = {
  productId: number;
  variantId: number;
  shopId: string | null;
  quantity: number;
  cylinderSaleMode: "new" | "exchange";
};

/**
 * The lines that can be ordered today, at today's prices, in the order given.
 * A line that can't is left out, with a sentence for the buyer.
 */
async function resolveCartLines(input: CartLineInput[]) {
  const notices: string[] = [];
  const lines: Array<CartLineInput & { price: string }> = [];
  if (input.length === 0) return { lines, notices };
  const [variants, snapshots] = await Promise.all([
    db.query.productVariant.findMany({
      where: inArray(productVariant.id, [
        ...new Set(input.map((line) => line.variantId)),
      ]),
      with: { catalogVariant: true, product: true },
    }),
    getRetailerCartInventorySnapshots(
      input.flatMap((line) =>
        line.shopId ? [{ ...line, shopId: line.shopId }] : [],
      ),
    ),
  ]);
  const variantById = new Map(variants.map((variant) => [variant.id, variant]));
  const referencePrices = await getReferenceVariantPricesByProduct(
    input.some((line) => !line.shopId) ? variants : [],
  );
  const now = new Date();

  for (const line of input) {
    const variant = variantById.get(line.variantId);
    const product = variant?.product;
    const name = product?.name ?? "A product";
    const snapshot = line.shopId
      ? snapshots.get(
          getRetailerCartInventoryKey({ ...line, shopId: line.shopId }),
        )
      : undefined;
    const orderable =
      variant != null &&
      product != null &&
      variant.productId === line.productId &&
      (line.shopId
        ? snapshot != null &&
          isSellableRetailerInventory(snapshot, {
            shopId: line.shopId,
            productId: line.productId,
          }) &&
          product.creatorSource === "shop" &&
          product.createdById === line.shopId &&
          product.status === "active" &&
          product.visibility === "public" &&
          (product.scheduledAt == null || product.scheduledAt <= now)
        : isOpenOrderReferenceSelectionEligible({ product, variant, now }));
    if (!orderable) {
      notices.push(`${name} can no longer be ordered and was removed.`);
      continue;
    }

    const exchangeEnabled = line.shopId
      ? retailerCylinderExchangeAvailable(snapshot)
      : Boolean(variant.exchangeEnabled);
    const cylinderSaleMode = exchangeEnabled ? line.cylinderSaleMode : "new";
    if (cylinderSaleMode !== line.cylinderSaleMode) {
      notices.push(`${name} is no longer sold as Exchange. It is now New.`);
    }
    const quantity = snapshot
      ? retailerOrderQuantity(retailerOrderRules(snapshot), line.quantity)
      : line.quantity;
    let price: string;
    try {
      price = resolveRetailerCylinderSale({
        newUnitPrice: snapshot
          ? snapshot.retailPrice!
          : getCanonicalReferenceVariantPrice(variant, referencePrices),
        exchangeEnabled,
        exchangeCreditAmount: variant.exchangeCreditAmount ?? "0",
        requestedMode: cylinderSaleMode,
        quantity,
      }).effectiveUnitPrice;
    } catch {
      notices.push(`${name} has no valid price and was removed.`);
      continue;
    }

    const twin = lines.find(
      (entry) =>
        entry.variantId === line.variantId &&
        entry.cylinderSaleMode === cylinderSaleMode,
    );
    if (twin) twin.quantity += quantity;
    else lines.push({ ...line, cylinderSaleMode, quantity, price });
  }
  return { lines, notices };
}

async function lockCustomerCart(
  transaction: CustomerDbTransaction,
  userId: string,
) {
  await transaction.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`customer-cart:${userId}`}, 0))`,
  );
}

async function assertCustomerCartSnapshot(
  transaction: CustomerDbTransaction,
  cartId: number,
  expected: CustomerCartLineSnapshot[],
) {
  const current = await transaction
    .select({
      id: cartItem.id,
      productId: cartItem.productId,
      variantId: cartItem.variantId,
      shopId: cartItem.shopId,
      quantity: cartItem.quantity,
      price: cartItem.price,
      cylinderSaleMode: cartItem.cylinderSaleMode,
    })
    .from(cartItem)
    .where(eq(cartItem.cartId, cartId));

  if (!isSameCustomerCartSnapshot(expected, current)) {
    throw new ORPCError("CONFLICT", {
      message:
        "Your cart changed while this order was being prepared. Review the cart and try again.",
    });
  }
}

function requireSellableRetailerCartDecision(
  decision: ReturnType<typeof getRetailerCartDecision>,
) {
  if (decision.ok) return decision;

  if (decision.reason === "not_sellable") {
    throw new ORPCError("NOT_FOUND", {
      message: "This product option is not available from this shop",
    });
  }
  throw new ORPCError("BAD_REQUEST", {
    message: "Quantity does not match this shop's order rules",
  });
}

const addressFormSchema = z.object({
  label: z.string().min(1, "Label is required"),
  recipientName: z.string().min(2, "Recipient name is required"),
  phone: z.string().min(10, "Valid phone number is required"),
  address: z.string().min(5, "Address is required"),
  city: z.string().min(2, "City is required"),
  area: z.string().optional(),
  postalCode: z.string().optional(),
  lat: z.string().optional(),
  lng: z.string().optional(),
  isDefault: z.boolean().optional(),
});

const profileFormSchema = z.object({
  businessName: z.string().min(1).max(100),
  ownerName: z.string().min(1).max(100),
  phoneNumber: z.string().optional().nullable(),
  vatNumber: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  facebook: z.string().url().optional().nullable().or(z.literal("")),
  whatsapp: z.string().optional().nullable(),
});

const optionalText = (max: number) => z.string().trim().max(max).optional();

/** One tab of the consumer's profile page. */
const profileAddressSchema = z.object({
  slot: z.enum(["home", "delivery"]),
  division: optionalText(100),
  district: optionalText(100),
  upazila: optionalText(150),
  area: optionalText(150),
  address: z.string().trim().min(5, "Enter the full address").max(500),
  postalCode: optionalText(20),
  lat: optionalText(30),
  lng: optionalText(30),
  isDefault: z.boolean(),
});

const myProfileSchema = z.object({
  ownerName: z.string().trim().min(1, "Enter your full name").max(100),
  phoneNumber: z
    .string()
    .trim()
    .refine(
      (value) => normalizeBangladeshPhoneNumber(value) != null,
      "Enter a valid phone number",
    ),
  whatsapp: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]{10,20}$/, "Enter a valid WhatsApp number"),
  /** Full addresses; an empty one removes what was saved. */
  facebook: z
    .string()
    .trim()
    .max(300)
    .regex(/^(https:\/\/www\.facebook\.com\/\S+)?$/, "Enter a Facebook address")
    .optional(),
  instagram: z
    .string()
    .trim()
    .max(300)
    .regex(
      /^(https:\/\/www\.instagram\.com\/\S+)?$/,
      "Enter an Instagram address",
    )
    .optional(),
  /** Only the tabs that were changed. */
  addresses: z.array(profileAddressSchema).max(2),
});

// ────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────

function parseWeightFromSize(size: string | null): number {
  if (!size || typeof size !== "string") return 0;
  const m = size.match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

// Simple in-memory delivery cost calculation (re-uses delivery rules from DB)
async function calculateDeliveryCost(
  totalWeightKg: number,
  _area?: string,
): Promise<number> {
  try {
    // Query delivery rules if the table exists
    const rules = await db.execute(
      sql`SELECT * FROM delivery_rule WHERE is_active = true ORDER BY sort_order ASC, id ASC`,
    );
    for (const rule of rules.rows as Array<{
      area: string | null;
      min_weight_kg: string | number | null;
      max_weight_kg: string | number | null;
      base_cost: string | number | null;
      per_kg_cost: string | number | null;
    }>) {
      const areaMatch =
        rule.area == null ||
        rule.area === "" ||
        (_area != null &&
          _area !== "" &&
          rule.area.toLowerCase() === _area.toLowerCase());
      if (!areaMatch) continue;
      const minKg = rule.min_weight_kg != null ? Number(rule.min_weight_kg) : 0;
      const maxKg =
        rule.max_weight_kg != null
          ? Number(rule.max_weight_kg)
          : Number.MAX_SAFE_INTEGER;
      if (totalWeightKg < minKg || totalWeightKg > maxKg) continue;
      const base = Number(rule.base_cost) || 0;
      const perKg = Number(rule.per_kg_cost) || 0;
      return Math.max(0, base + perKg * totalWeightKg);
    }
  } catch {
    // delivery_rule table may not exist – fall back to 0
  }
  return 0;
}

/**
 * A retailer order's delivery: what its products say delivery costs (client
 * 2026-12-21, item 15). The older weight rule and the seller's flat fee only
 * count when no product in the cart carries a cost. The quote and the placed
 * order both use this, so their totals match.
 */
async function getRetailDeliveryFees(input: {
  area?: string;
  configuration: { defaultShippingFee: number };
  deliveryMode: "self_pickup" | "courier";
  lines: Array<{ variantId: number | null; quantity: number }>;
  totalWeightKg: number;
}) {
  if (input.deliveryMode !== "courier") {
    return { deliveryFee: 0, shippingFee: 0 };
  }
  const productDelivery = await getProductDeliveryCost(
    input.lines.flatMap((line) =>
      line.variantId == null
        ? []
        : [{ variantId: line.variantId, quantity: line.quantity }],
    ),
  );
  if (productDelivery > 0) {
    return { deliveryFee: productDelivery, shippingFee: 0 };
  }
  return {
    deliveryFee: await calculateDeliveryCost(input.totalWeightKg, input.area),
    shippingFee: input.configuration.defaultShippingFee,
  };
}

async function getSellerCheckoutConfiguration(ownerId: string) {
  const setting = await db.query.checkoutSetting.findFirst({
    where: eq(checkoutSetting.ownerId, ownerId),
  });
  return {
    allowSelfPickup: setting?.allowSelfPickup ?? true,
    allowCourier: setting?.allowCourier ?? true,
    allowRetailDeposits: setting?.allowRetailDeposits ?? false,
    defaultShippingFee: Number(setting?.defaultShippingFee ?? 0),
    taxPercentage: Number(setting?.taxPercentage ?? 0),
    wholesaleCreditDays: setting?.wholesaleCreditDays ?? 0,
  };
}

async function getCheckoutPromotionRecord(input: {
  sellerId: string;
  code?: string | null;
}): Promise<CheckoutPromotionRecord | null> {
  const normalizedCode = normalizePromotionCode(input.code);
  if (!normalizedCode) return null;

  const promotion = await db.query.checkoutPromotion.findFirst({
    where: and(
      eq(checkoutPromotion.ownerId, input.sellerId),
      sql`upper(${checkoutPromotion.code}) = ${normalizedCode}`,
    ),
  });
  if (!promotion) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Promotion code was not found for this seller",
    });
  }
  return {
    id: promotion.id,
    ownerId: promotion.ownerId,
    code: promotion.code,
    audience: promotion.audience,
    isActive: promotion.isActive,
    type: promotion.type,
    value: Number(promotion.value),
    minimumSubtotal: Number(promotion.minimumSubtotal),
    maximumDiscount:
      promotion.maximumDiscount == null
        ? null
        : Number(promotion.maximumDiscount),
    startsAt: promotion.startsAt,
    endsAt: promotion.endsAt,
    usageLimit: promotion.usageLimit,
    usedCount: promotion.usedCount,
  };
}

async function getRetailCheckoutQuoteContext(userId: string) {
  const userCart = await db.query.cart.findFirst({
    where: eq(cart.userId, userId),
    with: {
      items: {
        orderBy: NEWEST_CART_LINE_FIRST,
        with: {
          product: true,
          variant: { with: { sourceVariantOption: true } },
        },
      },
    },
  });
  if (
    !userCart ||
    userCart.items.length === 0 ||
    userCart.mode !== "direct" ||
    !userCart.directShopId
  ) {
    throw new ORPCError("BAD_REQUEST", {
      message: "A direct retailer cart is required for checkout",
    });
  }

  const retailerInventoryByKey = await getRetailerCartInventorySnapshots(
    userCart.items.flatMap((item) =>
      item.shopId && item.variantId
        ? [
            {
              shopId: item.shopId,
              productId: item.productId,
              variantId: item.variantId,
            },
          ]
        : [],
    ),
  );
  let totalWeightKg = 0;
  const lines = userCart.items.map((item) => {
    if (!item.shopId || !item.variantId || !item.variant) {
      throw new ORPCError("BAD_REQUEST", {
        message: `${item.product?.name ?? "Product"} is missing its retailer variant`,
      });
    }
    const inventorySnapshot = retailerInventoryByKey.get(
      getRetailerCartInventoryKey({
        shopId: item.shopId,
        productId: item.productId,
        variantId: item.variantId,
      }),
    );
    const decision = getCustomerOrderLineDecision(inventorySnapshot, {
      shopId: item.shopId,
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
      referenceProductInStock: item.product?.inStock ?? false,
      referenceAvailableQuantity: item.variant.stockQuantity,
    });
    if (!decision.ok || decision.source !== "retailer") {
      throw new ORPCError("BAD_REQUEST", {
        message: `${item.product?.name ?? "Product"} is no longer sold by this retailer`,
      });
    }
    const cylinderSale = resolveRetailerCylinderSale({
      newUnitPrice: decision.retailPrice,
      exchangeEnabled: inventorySnapshot?.exchangeEnabled ?? false,
      exchangeCreditAmount: inventorySnapshot?.exchangeCreditAmount ?? "0",
      requestedMode: item.cylinderSaleMode,
      quantity: item.quantity,
    });
    totalWeightKg += Number(item.variant.weightKg ?? 0) * item.quantity;
    return {
      key: `${item.id}:${item.variantId}:${cylinderSale.mode}`,
      quantity: item.quantity,
      unitPrice: Number(cylinderSale.effectiveUnitPrice),
      variantId: item.variantId,
      productId: item.productId,
    };
  });

  return {
    sellerId: userCart.directShopId,
    lines: lines.map(({ key, quantity, unitPrice }) => ({
      key,
      quantity,
      unitPrice,
    })),
    // The cart as the retailer's offer engine reads it (item 16).
    offerLines: lines.map((line) => ({
      variantId: line.variantId,
      productId: line.productId,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.quantity * line.unitPrice,
    })),
    totalWeightKg,
  };
}

function asNumber(value: unknown): number {
  const parsed =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? "0"));
  return Number.isFinite(parsed) ? parsed : 0;
}

function isConsumerVisibleVariant(variant: any): boolean {
  const isRetailType =
    variant.variantType === "retail" || variant.variantType == null;
  const isConsumerRole =
    variant.visibilityRole === "consumer" ||
    variant.visibilityRole === "all" ||
    variant.visibilityRole == null;

  return variant.isActive !== false && isRetailType && isConsumerRole;
}

function getVariantOptionLabel(option: any): string {
  return option ? resolveVariantOption(option).label : "Variant";
}

function getVariantUnitLabel(option: any): string {
  return option ? resolveVariantOption(option).orderUnit : "";
}

function getActiveReferencePrices(productRow: any) {
  const activeConsumerVariants = (productRow.variants ?? []).filter(
    isConsumerVisibleVariant,
  );
  const variantPriceIds = new Set(
    activeConsumerVariants
      .map((variant: any) => variant.sourceVariantPriceId)
      .filter((id: number | null | undefined): id is number => id != null),
  );

  return (productRow.variantPrices ?? []).filter((priceRow: any) => {
    if (priceRow.isActive === false) return false;
    if (variantPriceIds.size === 0) return true;
    return variantPriceIds.has(priceRow.id);
  });
}

/**
 * Buyer-visible products. Unlisted products stay out of lists and search but
 * open by link, so only the product page passes allowUnlisted.
 */
function getWebViewProductConditions(
  { allowUnlisted = false }: { allowUnlisted?: boolean } = {},
) {
  const scheduledCondition = or(
    isNull(product.scheduledAt),
    lte(product.scheduledAt, new Date()),
  );

  return [
    eq(product.status, "active"),
    allowUnlisted
      ? inArray(product.visibility, ["public", "unlisted"])
      : eq(product.visibility, "public"),
    scheduledCondition,
  ].filter(Boolean) as SQL[];
}

type ReferencePriceEntry = {
  productRow: any;
  row: any;
  price: number;
};

function getProductReferencePriceEntries(
  productRows: any[],
): ReferencePriceEntry[] {
  return productRows.flatMap((productRow) =>
    getActiveReferencePrices(productRow).map((row: any) => ({
      productRow,
      row,
      price: asNumber(row.consumerPrice),
    })),
  );
}

function getLowestReferencePriceFromRows(productRows: any[]) {
  const priced = getProductReferencePriceEntries(productRows)
    .filter((entry) => entry.price > 0)
    .sort((a, b) => a.price - b.price);

  if (priced[0]) return priced[0];

  return (
    productRows
      .map((productRow) => ({
        productRow,
        row: null,
        price: asNumber(productRow.price),
      }))
      .filter((entry) => entry.price > 0)
      .sort((a, b) => a.price - b.price)[0] ?? null
  );
}

function getPrimaryWebViewProduct(productRows: any[]) {
  return (
    productRows.find((productRow) => productRow.creatorSource === "admin") ??
    productRows[0] ??
    null
  );
}

function getScopedWebViewProductRows(productRows: any[]) {
  const adminRows = productRows.filter(
    (productRow) => productRow.creatorSource === "admin",
  );

  return adminRows.length > 0 ? adminRows : productRows;
}

function serializeWebViewCoreProduct(
  coreProduct: any,
  productRows: any[],
  reviewStatsMap: Record<
    number,
    { averageRating: number; totalReviews: number }
  >,
  sellerCountMap: Record<number, number>,
) {
  const primaryProduct = getPrimaryWebViewProduct(productRows);
  const lowest = getLowestReferencePriceFromRows(productRows);
  const fallbackPrice = asNumber(primaryProduct?.price);
  const displayPrice = lowest?.price ?? fallbackPrice;
  const referenceRow = lowest?.row;
  const identityDescription =
    coreProduct.description ||
    primaryProduct?.shortDescription ||
    primaryProduct?.description ||
    "";

  return {
    id: coreProduct.id,
    name: coreProduct.name,
    slug: coreProduct.slug,
    shortDescription:
      primaryProduct?.shortDescription ?? coreProduct.description ?? null,
    coreIdentity: {
      id: coreProduct.id,
      name: coreProduct.name,
      sku: coreProduct.sku ?? primaryProduct?.sku ?? null,
      description: identityDescription,
    },
    image: coreProduct.image || primaryProduct?.image || null,
    price: displayPrice,
    unitLabel: referenceRow
      ? getVariantUnitLabel(referenceRow.variantOption)
      : primaryProduct?.size,
    variantLabel: referenceRow
      ? getVariantOptionLabel(referenceRow.variantOption)
      : primaryProduct?.size,
    inStock: productRows.some((productRow) => productRow.inStock),
    category: coreProduct.category,
    subCategory: coreProduct.subCategory,
    reviewStats: reviewStatsMap[coreProduct.id] ?? {
      averageRating: 0,
      totalReviews: 0,
    },
    sellerCount: sellerCountMap[coreProduct.id] ?? 0,
  };
}

function isBetterReferencePriceEntry(
  next: ReferencePriceEntry,
  current: ReferencePriceEntry,
) {
  const nextPrice = asNumber(next.row.consumerPrice);
  const currentPrice = asNumber(current.row.consumerPrice);

  if (nextPrice > 0 && currentPrice <= 0) return true;
  if (nextPrice <= 0 && currentPrice > 0) return false;
  if (nextPrice !== currentPrice) return nextPrice < currentPrice;
  return (next.row.sortOrder ?? 0) < (current.row.sortOrder ?? 0);
}

function getUniqueReferencePriceEntries(productRows: any[]) {
  const selected = new Map<string, ReferencePriceEntry>();

  for (const entry of getProductReferencePriceEntries(productRows)) {
    const key = `${entry.row.brandId ?? "default"}:${entry.row.variantOptionId}`;
    const current = selected.get(key);
    if (!current || isBetterReferencePriceEntry(entry, current)) {
      selected.set(key, entry);
    }
  }

  return Array.from(selected.values()).sort((a, b) => {
    if (a.price > 0 && b.price <= 0) return -1;
    if (a.price <= 0 && b.price > 0) return 1;
    const priceDiff = a.price - b.price;
    if (priceDiff !== 0) return priceDiff;
    return getVariantOptionLabel(a.row.variantOption).localeCompare(
      getVariantOptionLabel(b.row.variantOption),
    );
  });
}

function uniqueStrings(values: Array<string | null | undefined>) {
  return Array.from(
    new Set(values.filter((value): value is string => !!value?.trim())),
  );
}

function productRowsMatchBrandFilter(productRows: any[], brandIds: number[]) {
  if (brandIds.length === 0) return true;

  return productRows.some(
    (productRow) =>
      (productRow.productBrands ?? []).some((link: any) =>
        brandIds.includes(link.brandId),
      ) ||
      (productRow.variantPrices ?? []).some(
        (priceRow: any) =>
          priceRow.isActive !== false &&
          priceRow.brandId != null &&
          brandIds.includes(priceRow.brandId),
      ),
  );
}

async function getCoreReviewStatsMap(coreProductIds: number[]) {
  const reviewStatsMap: Record<
    number,
    { averageRating: number; totalReviews: number }
  > = {};

  if (coreProductIds.length === 0) return reviewStatsMap;

  const reviewRows = await db
    .select({
      coreProductId: product.coreProductId,
      averageRating: avg(productReview.rating),
      totalReviews: count(productReview.id),
    })
    .from(productReview)
    .innerJoin(product, eq(productReview.productId, product.id))
    .where(
      and(
        inArray(product.coreProductId, coreProductIds),
        ...getWebViewProductConditions(),
      ),
    )
    .groupBy(product.coreProductId);

  for (const row of reviewRows) {
    if (row.coreProductId == null) continue;
    reviewStatsMap[row.coreProductId] = {
      averageRating: row.averageRating
        ? Number.parseFloat(row.averageRating)
        : 0,
      totalReviews: row.totalReviews || 0,
    };
  }

  return reviewStatsMap;
}

async function getCoreSellerCountMap(coreProductIds: number[]) {
  const sellerCountMap: Record<number, number> = {};

  if (coreProductIds.length === 0) return sellerCountMap;

  const sellerRows = await db
    .select({
      coreProductId: product.coreProductId,
      sellerCount: sql<number>`COUNT(DISTINCT ${inventory.ownerId})`.mapWith(
        Number,
      ),
    })
    .from(inventory)
    .innerJoin(productVariant, eq(inventory.variantId, productVariant.id))
    .innerJoin(product, eq(productVariant.productId, product.id))
    .innerJoin(user, eq(inventory.ownerId, user.id))
    .where(
      and(
        eq(inventory.ownerType, "shop"),
        inArray(product.coreProductId, coreProductIds),
        ...getWebViewProductConditions(),
        eq(productVariant.isActive, true),
        sql`CAST(${inventory.availableQty} AS numeric) > 0`,
        eq(user.role, "shop_owner"),
        eq(user.sellerStatus, "approved"),
      ),
    )
    .groupBy(product.coreProductId);

  for (const row of sellerRows) {
    if (row.coreProductId == null) continue;
    sellerCountMap[row.coreProductId] = row.sellerCount || 0;
  }

  return sellerCountMap;
}

type AdminReferenceProductIdentity = {
  brandId: number | null;
  coreProductId: number | null;
};

async function getReferenceSellerCountMap(
  referenceProducts: AdminReferenceProductIdentity[],
) {
  const sellerCountMap: Record<string, number> = {};
  const coreProductIds = [
    ...new Set(
      referenceProducts
        .map((referenceProduct) => referenceProduct.coreProductId)
        .filter((id): id is number => id != null),
    ),
  ];

  if (coreProductIds.length === 0) return sellerCountMap;

  const sellerRows = await db
    .select({
      brandId: product.brandId,
      coreProductId: product.coreProductId,
      sellerCount: sql<number>`COUNT(DISTINCT ${inventory.ownerId})`.mapWith(
        Number,
      ),
    })
    .from(inventory)
    .innerJoin(productVariant, eq(inventory.variantId, productVariant.id))
    .innerJoin(product, eq(productVariant.productId, product.id))
    .innerJoin(user, eq(inventory.ownerId, user.id))
    .where(
      and(
        eq(inventory.ownerType, "shop"),
        inArray(product.coreProductId, coreProductIds),
        ...getWebViewProductConditions(),
        eq(productVariant.isActive, true),
        sql`CAST(${inventory.availableQty} AS numeric) > 0`,
        eq(user.role, "shop_owner"),
        eq(user.sellerStatus, "approved"),
      ),
    )
    .groupBy(product.coreProductId, product.brandId);

  for (const row of sellerRows) {
    if (row.coreProductId == null) continue;
    sellerCountMap[getReferenceSellerKey(row.coreProductId, row.brandId)] =
      row.sellerCount || 0;
  }

  return sellerCountMap;
}

async function getReferenceReviewStatsMap(productIds: number[]) {
  const reviewStatsMap: Record<
    number,
    { averageRating: number; totalReviews: number }
  > = {};

  if (productIds.length === 0) return reviewStatsMap;

  const reviewRows = await db
    .select({
      averageRating: avg(productReview.rating),
      productId: productReview.productId,
      totalReviews: count(productReview.id),
    })
    .from(productReview)
    .where(inArray(productReview.productId, productIds))
    .groupBy(productReview.productId);

  for (const row of reviewRows) {
    reviewStatsMap[row.productId] = {
      averageRating: row.averageRating
        ? Number.parseFloat(row.averageRating)
        : 0,
      totalReviews: row.totalReviews || 0,
    };
  }

  return reviewStatsMap;
}

async function getShopProductSoldOrderCountMap(
  shopId: string,
  productIds: number[],
) {
  const soldOrderCountMap: Record<number, number> = {};

  if (productIds.length === 0) return soldOrderCountMap;

  const soldRows = await db
    .select({
      productId: orderItem.productId,
      totalOrders: sql<number>`COUNT(DISTINCT ${order.id})::int`,
    })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(
      and(
        eq(order.shopId, shopId),
        eq(order.orderType, "b2c"),
        eq(order.status, "delivered"),
        inArray(orderItem.productId, productIds),
      ),
    )
    .groupBy(orderItem.productId);

  for (const row of soldRows) {
    soldOrderCountMap[row.productId] = Number(row.totalOrders) || 0;
  }

  return soldOrderCountMap;
}

// ════════════════════════════════════════════════════════════════
// QUERIES (read-only, customer-facing)
// ════════════════════════════════════════════════════════════════

const queries = {
  // ── Products ─────────────────────────────────────────────────

  /** Get admin core products for the web-view reference marketplace */
  getWebViewProducts: adminProcedure
    .route({
      method: "GET",
      path: "/customer/web-view-products",
      tags: ["Customer"],
      summary: "Get public web view reference products",
    })
    .input(productFiltersSchema)
    .handler(async ({ input }) => {
      const {
        category: categorySlug,
        subcategory,
        brand: brandSlug,
        minPrice,
        maxPrice,
        search,
        sort = "newest",
        page: pageStr = "1",
        limit: limitStr = "12",
      } = input;

      const page = Math.max(1, Number.parseInt(pageStr, 10) || 1);
      const limit = Math.max(
        1,
        Math.min(60, Number.parseInt(limitStr, 10) || 12),
      );
      const offset = (page - 1) * limit;
      const conditions: SQL[] = [];
      let brandFilterIds: number[] = [];

      if (categorySlug) {
        const slugs = categorySlug.split(",").filter(Boolean);
        const cats = await db.query.category.findMany({
          where: inArray(category.slug, slugs),
        });
        if (cats.length === 0) {
          return {
            products: [],
            pagination: { page, limit, totalCount: 0, totalPages: 0 },
          };
        }
        conditions.push(
          inArray(
            coreProductIdentity.categoryId,
            cats.map((c) => c.id),
          ),
        );
      }

      if (subcategory) {
        const slugs = subcategory.split(",").filter(Boolean);
        const subs = await db.query.subCategory.findMany({
          where: inArray(subCategory.slug, slugs),
        });
        if (subs.length > 0) {
          conditions.push(
            inArray(
              coreProductIdentity.subCategoryId,
              subs.map((s) => s.id),
            ),
          );
        }
      }

      if (brandSlug) {
        const slugs = brandSlug.split(",").filter(Boolean);
        const brands = await db.query.brand.findMany({
          where: inArray(brand.slug, slugs),
        });
        if (brands.length === 0) {
          return {
            products: [],
            pagination: { page, limit, totalCount: 0, totalPages: 0 },
          };
        }

        brandFilterIds = brands.map((b) => b.id);
      }

      if (search?.trim()) {
        const q = `%${search.trim()}%`;
        const searchCondition = or(
          ilike(coreProductIdentity.name, q),
          ilike(coreProductIdentity.description, q),
          ilike(coreProductIdentity.sku, q),
        );
        if (searchCondition) conditions.push(searchCondition);
      }

      const coreRows = await db.query.coreProductIdentity.findMany({
        where: conditions.length > 0 ? and(...conditions) : undefined,
        with: {
          category: { columns: { name: true, slug: true } },
          subCategory: { columns: { name: true, slug: true } },
        },
        orderBy: [desc(coreProductIdentity.createdAt)],
      });

      const coreProductIds = coreRows.map((coreProduct) => coreProduct.id);
      const productRows =
        coreProductIds.length > 0
          ? await db.query.product.findMany({
              where: and(
                ...getWebViewProductConditions(),
                inArray(product.coreProductId, coreProductIds),
              ),
              with: {
                category: { columns: { name: true, slug: true } },
                subCategory: { columns: { name: true, slug: true } },
                coreProduct: true,
                images: true,
                productBrands: { with: { brand: true } },
                variantPrices: {
                  with: {
                    brand: true,
                    variantOption: true,
                  },
                },
                variants: {
                  with: {
                    brand: true,
                    sourceVariantOption: true,
                  },
                },
              },
              orderBy: [desc(product.createdAt)],
            })
          : [];

      const productRowsByCoreId = new Map<number, any[]>();
      for (const productRow of productRows) {
        if (productRow.coreProductId == null) continue;
        const rows = productRowsByCoreId.get(productRow.coreProductId) ?? [];
        rows.push(productRow);
        productRowsByCoreId.set(productRow.coreProductId, rows);
      }

      const [reviewStatsMap, sellerCountMap] = await Promise.all([
        getCoreReviewStatsMap(coreProductIds),
        getCoreSellerCountMap(coreProductIds),
      ]);

      let serialized = coreRows
        .map((coreProduct) => {
          const scopedRows = getScopedWebViewProductRows(
            productRowsByCoreId.get(coreProduct.id) ?? [],
          );

          return { coreProduct, scopedRows };
        })
        .filter(({ scopedRows }) =>
          productRowsMatchBrandFilter(scopedRows, brandFilterIds),
        )
        .map(({ coreProduct, scopedRows }) =>
          serializeWebViewCoreProduct(
            coreProduct,
            scopedRows,
            reviewStatsMap,
            sellerCountMap,
          ),
        );

      if (minPrice) {
        const minValue = asNumber(minPrice);
        serialized = serialized.filter((p) => asNumber(p.price) >= minValue);
      }
      if (maxPrice) {
        const maxValue = asNumber(maxPrice);
        serialized = serialized.filter((p) => asNumber(p.price) <= maxValue);
      }

      serialized = serialized.sort((a, b) => {
        switch (sort) {
          case "price-asc":
          case "price_asc":
            return asNumber(a.price) - asNumber(b.price);
          case "price-desc":
          case "price_desc":
            return asNumber(b.price) - asNumber(a.price);
          case "name-asc":
          case "name_asc":
            return a.name.localeCompare(b.name);
          case "name-desc":
          case "name_desc":
            return b.name.localeCompare(a.name);
          default:
            return 0;
        }
      });

      const totalCount = serialized.length;
      const products = serialized.slice(offset, offset + limit);

      return {
        products,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages: Math.ceil(totalCount / limit),
        },
      };
    }),

  /** Get one core product reference detail for the web-view modal */
  getWebViewProductDetail: adminProcedure
    .route({
      method: "GET",
      path: "/customer/web-view-products/detail",
      tags: ["Customer"],
      summary: "Get public web view reference product detail",
    })
    .input(webViewProductDetailSchema)
    .handler(async ({ input }) => {
      const identityCondition = input.id
        ? eq(coreProductIdentity.id, input.id)
        : eq(coreProductIdentity.slug, input.slug?.trim() ?? "");

      let found = await db.query.coreProductIdentity.findFirst({
        where: identityCondition,
        with: {
          category: { columns: { name: true, slug: true } },
          subCategory: { columns: { name: true, slug: true } },
        },
      });

      if (!found) {
        const productIdentityCondition = input.id
          ? eq(product.id, input.id)
          : eq(product.slug, input.slug?.trim() ?? "");
        const foundProduct = await db.query.product.findFirst({
          where: and(
            ...getWebViewProductConditions(),
            productIdentityCondition,
          ),
          columns: { coreProductId: true },
        });

        if (foundProduct?.coreProductId) {
          found = await db.query.coreProductIdentity.findFirst({
            where: eq(coreProductIdentity.id, foundProduct.coreProductId),
            with: {
              category: { columns: { name: true, slug: true } },
              subCategory: { columns: { name: true, slug: true } },
            },
          });
        }
      }

      if (!found) {
        throw new ORPCError("NOT_FOUND", { message: "Product not found" });
      }

      const allProductRows = await db.query.product.findMany({
        where: and(
          ...getWebViewProductConditions(),
          eq(product.coreProductId, found.id),
        ),
        with: {
          images: true,
          productBrands: { with: { brand: true } },
          variantPrices: {
            with: {
              brand: true,
              variantOption: true,
            },
          },
          variants: {
            with: {
              brand: true,
              sourceVariantOption: true,
            },
          },
        },
        orderBy: [desc(product.createdAt)],
      });
      const productRows = getScopedWebViewProductRows(allProductRows);

      const primaryProduct = getPrimaryWebViewProduct(productRows);
      const [reviewStatsMap, sellerCountMap] = await Promise.all([
        getCoreReviewStatsMap([found.id]),
        getCoreSellerCountMap([found.id]),
      ]);
      const summary = serializeWebViewCoreProduct(
        found,
        productRows,
        reviewStatsMap,
        sellerCountMap,
      );
      const activeConsumerVariants = productRows.flatMap((productRow) =>
        (productRow.variants ?? []).filter(isConsumerVisibleVariant),
      );
      const variantByPriceId = new Map<number, any>();
      for (const variant of activeConsumerVariants) {
        if (variant.sourceVariantPriceId != null) {
          variantByPriceId.set(variant.sourceVariantPriceId, variant);
        }
      }

      const brandMap = new Map<
        number,
        { id: number; name: string; slug: string | null; logo: string | null }
      >();

      for (const productRow of productRows) {
        for (const link of productRow.productBrands ?? []) {
          if (link.brand) {
            brandMap.set(link.brand.id, {
              id: link.brand.id,
              name: link.brand.name,
              slug: link.brand.slug,
              logo: link.brand.logo,
            });
          }
        }
      }

      const variantMap = new Map<
        number,
        {
          id: number;
          label: string;
          unitLabel: string;
          unit: string | null;
          size: string | null;
          variantType: string | null;
        }
      >();

      for (const variant of activeConsumerVariants) {
        if (variant.brand) {
          brandMap.set(variant.brand.id, {
            id: variant.brand.id,
            name: variant.brand.name,
            slug: variant.brand.slug,
            logo: variant.brand.logo,
          });
        }

        const variantOption = variant.sourceVariantOption;
        if (variantOption) {
          variantMap.set(variantOption.id, {
            id: variantOption.id,
            label: variant.unitLabel || getVariantOptionLabel(variantOption),
            unitLabel: getVariantUnitLabel(variantOption),
            unit: variantOption.unit,
            size: variantOption.size,
            variantType: variantOption.variantType,
          });
        }
      }

      const referencePrices = getUniqueReferencePriceEntries(productRows).map(
        ({ row: priceRow }) => {
          if (priceRow.brand) {
            brandMap.set(priceRow.brand.id, {
              id: priceRow.brand.id,
              name: priceRow.brand.name,
              slug: priceRow.brand.slug,
              logo: priceRow.brand.logo,
            });
          }

          const generatedVariant = variantByPriceId.get(priceRow.id);
          const variantOption = priceRow.variantOption;
          if (variantOption) {
            variantMap.set(variantOption.id, {
              id: variantOption.id,
              label:
                generatedVariant?.unitLabel ||
                getVariantOptionLabel(variantOption),
              unitLabel: getVariantUnitLabel(variantOption),
              unit: variantOption.unit,
              size: variantOption.size,
              variantType: variantOption.variantType,
            });
          }

          return {
            id: priceRow.id,
            brandId: priceRow.brandId,
            brandName: priceRow.brand?.name ?? null,
            variantOptionId: priceRow.variantOptionId,
            variantId: generatedVariant?.id ?? null,
            variantLabel:
              generatedVariant?.unitLabel ||
              getVariantOptionLabel(variantOption),
            unitLabel: getVariantUnitLabel(variantOption),
            consumerPrice: asNumber(priceRow.consumerPrice),
            color: generatedVariant?.color ?? null,
            size: generatedVariant?.size ?? variantOption?.size ?? null,
            packType: generatedVariant?.packType ?? null,
          };
        },
      );

      const brands = Array.from(brandMap.values());
      const returnableProducts = productRows.filter(
        (productRow) => productRow.isReturnablePack,
      );
      const packDepositAmount =
        returnableProducts
          .map((productRow) => asNumber(productRow.defaultPackDepositAmount))
          .find((value) => value > 0) ?? 0;

      return {
        product: {
          ...summary,
          description: primaryProduct?.description ?? found.description,
          videoUrl: primaryProduct?.videoUrl ?? null,
          images: uniqueStrings([
            found.image,
            ...productRows.flatMap((productRow) => [
              productRow.image,
              ...((productRow.images ?? []).map(
                (image: any) => image.imageUrl,
              ) ?? []),
            ]),
          ]),
          brands:
            brands.length > 0
              ? brands
              : [{ id: null, name: "Default", slug: null, logo: null }],
          variants: Array.from(variantMap.values()),
          referencePrices,
          emptyPackReturn: {
            enabled: returnableProducts.length > 0,
            depositAmount: packDepositAmount,
            companies: uniqueStrings(
              returnableProducts.flatMap(
                (productRow) => productRow.allowedPackBrands ?? [],
              ),
            ),
            packSizes: uniqueStrings(
              returnableProducts.flatMap(
                (productRow) => productRow.allowedPackSizes ?? [],
              ),
            ),
          },
        },
      };
    }),

  /** Get admin-created branded reference products for public discovery */
  getReferenceProducts: publicProcedure
    .route({
      method: "GET",
      path: "/customer/reference-products",
      tags: ["Customer"],
      summary: "Get public admin reference products",
    })
    .input(productFiltersSchema)
    .handler(async ({ input }) => {
      const {
        category: categorySlug,
        subcategory,
        brand: brandSlug,
        minPrice,
        maxPrice,
        inStock: inStockString,
        search,
        sort = "newest",
        page: pageString = "1",
        limit: limitString = "12",
      } = input;

      const page = Math.max(1, Number.parseInt(pageString, 10) || 1);
      const limit = Math.max(
        1,
        Math.min(100, Number.parseInt(limitString, 10) || 12),
      );
      const offset = (page - 1) * limit;
      const emptyResult = () => ({
        products: [],
        pagination: { page, limit, totalCount: 0, totalPages: 0 },
      });
      const conditions: SQL[] = [
        ...getWebViewProductConditions(),
        eq(product.creatorSource, "admin"),
        isNotNull(product.coreProductId),
        isNotNull(product.brandId),
      ];

      if (categorySlug) {
        const categorySlugs = categorySlug.split(",").filter(Boolean);
        const categories = await db.query.category.findMany({
          where: inArray(category.slug, categorySlugs),
          columns: { id: true },
        });
        if (categories.length === 0) return emptyResult();
        conditions.push(
          inArray(
            product.categoryId,
            categories.map((categoryRow) => categoryRow.id),
          ),
        );
      }

      if (subcategory) {
        const subcategorySlugs = subcategory.split(",").filter(Boolean);
        const subcategories = await db.query.subCategory.findMany({
          where: inArray(subCategory.slug, subcategorySlugs),
          columns: { id: true },
        });
        if (subcategories.length === 0) return emptyResult();
        conditions.push(
          inArray(
            product.subCategoryId,
            subcategories.map((subcategoryRow) => subcategoryRow.id),
          ),
        );
      }

      if (brandSlug) {
        const brandSlugs = brandSlug.split(",").filter(Boolean);
        const brands = await db.query.brand.findMany({
          where: inArray(brand.slug, brandSlugs),
          columns: { id: true },
        });
        if (brands.length === 0) return emptyResult();
        conditions.push(
          inArray(
            product.brandId,
            brands.map((brandRow) => brandRow.id),
          ),
        );
      }

      if (search?.trim()) {
        conditions.push(ilike(product.name, `%${search.trim()}%`));
      }

      if (inStockString === "true") conditions.push(eq(product.inStock, true));
      if (inStockString === "false")
        conditions.push(eq(product.inStock, false));

      const referenceProductRows = await db.query.product.findMany({
        where: and(...conditions),
        with: {
          category: { columns: { slug: true, name: true } },
          subCategory: { columns: { name: true } },
          brand: {
            columns: { id: true, name: true, slug: true, logo: true },
          },
          images: true,
          variants: {
            columns: {
              catalogVariantId: true,
              exchangeEnabled: true,
              exchangeCreditAmount: true,
              id: true,
              isActive: true,
              price: true,
              productId: true,
              quantitySelectorLabel: true,
              sku: true,
              sortOrder: true,
              sourceVariantPriceId: true,
              sourceVariantOptionId: true,
              unitLabel: true,
              visibilityRole: true,
            },
            with: {
              catalogVariant: {
                columns: {
                  brandId: true,
                  configurationState: true,
                  coreProductId: true,
                  isActive: true,
                },
              },
            },
          },
          variantPrices: {
            columns: {
              brandId: true,
              consumerPrice: true,
              id: true,
              isActive: true,
              variantOptionId: true,
            },
          },
        },
      });

      const referenceProducts = referenceProductRows.filter(
        (referenceProduct) => isAdminReferenceProductComplete(referenceProduct),
      );

      const productIds = referenceProducts.map(
        (referenceProduct) => referenceProduct.id,
      );
      const [reviewStatsMap, sellerCountMap] = await Promise.all([
        getReferenceReviewStatsMap(productIds),
        getReferenceSellerCountMap(referenceProducts),
      ]);

      let serializedProducts = referenceProducts.map((referenceProduct) => {
        const effectivePrice =
          getReferenceProductEffectivePrice(referenceProduct);
        const cylinderPricing =
          referenceProduct.category?.slug === "lpg"
            ? getReferenceCylinderPricing(referenceProduct)
            : null;
        const {
          variantPrices: _variantPrices,
          variants: _variants,
          ...productData
        } = referenceProduct;
        const sellerCount = referenceProduct.coreProductId
          ? sellerCountMap[
              getReferenceSellerKey(
                referenceProduct.coreProductId,
                referenceProduct.brandId,
              )
            ] || 0
          : 0;
        const cardVariants = referenceProduct.variants
          .filter((variant) =>
            isOpenOrderReferenceSelectionEligible({
              product: referenceProduct,
              variant,
            }),
          )
          .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
          .map((variant) => {
            return {
              variantId: variant.id,
              sku: variant.sku,
              unitLabel: variant.unitLabel,
              quantitySelectorLabel: variant.quantitySelectorLabel,
              referencePrice: getReferenceVariantUnitPrice(
                variant,
                referenceProduct.variantPrices,
              ),
              sortOrder: variant.sortOrder,
              exchangeEnabled: Boolean(variant.exchangeEnabled),
              exchangeCreditAmount: variant.exchangeCreditAmount,
            };
          });

        return {
          ...productData,
          canExchange: referenceProductCanExchange(referenceProduct),
          cylinderSale: cylinderPricing
            ? {
                supportsNew: cylinderPricing.supportsNew,
                exchangeAvailable: cylinderPricing.exchangeAvailable,
              }
            : null,
          referencePricing: cylinderPricing
            ? {
                newFrom: cylinderPricing.newFrom,
                exchangeFrom: cylinderPricing.exchangeFrom,
              }
            : null,
          price: effectivePrice,
          variants: cardVariants,
          reviewStats: reviewStatsMap[referenceProduct.id] || {
            averageRating: 0,
            totalReviews: 0,
          },
          sellerCount,
        };
      });

      if (minPrice != null && minPrice !== "") {
        const minimumPrice = asNumber(minPrice);
        serializedProducts = serializedProducts.filter(
          (referenceProduct) =>
            asNumber(referenceProduct.price) >= minimumPrice,
        );
      }
      if (maxPrice != null && maxPrice !== "") {
        const maximumPrice = asNumber(maxPrice);
        serializedProducts = serializedProducts.filter(
          (referenceProduct) =>
            asNumber(referenceProduct.price) <= maximumPrice,
        );
      }

      serializedProducts = sortReferenceProducts(serializedProducts, sort);
      const totalCount = serializedProducts.length;

      return {
        products: serializedProducts.slice(offset, offset + limit),
        pagination: {
          page,
          limit,
          totalCount,
          totalPages: Math.ceil(totalCount / limit),
        },
      };
    }),

  /** Get customer products with full-featured filtering & pagination */
  getCustomerProducts: publicProcedure
    .route({
      method: "GET",
      path: "/customer/products",
      tags: ["Customer"],
      summary: "Get customer products with filters",
    })
    .input(productFiltersSchema)
    .handler(async ({ input }) => {
      const {
        category: categorySlug,
        subcategory,
        brand: brandSlug,
        minPrice,
        maxPrice,
        inStock: inStockStr,
        search,
        sort = "newest",
        page: pageStr = "1",
        limit: limitStr = "12",
      } = input;

      const page = Math.max(1, parseInt(pageStr, 10) || 1);
      const limit = Math.max(1, Math.min(100, parseInt(limitStr, 10) || 12));
      const offset = (page - 1) * limit;

      // Only active, public, non-scheduled products are sellable
      const conditions: SQL[] = [...getWebViewProductConditions()];

      // Category filter
      if (categorySlug) {
        const slugs = categorySlug.split(",").filter(Boolean);
        const cats = await db.query.category.findMany({
          where: inArray(category.slug, slugs),
        });
        if (cats.length > 0) {
          conditions.push(
            inArray(
              product.categoryId,
              cats.map((c) => c.id),
            ),
          );
        } else {
          return {
            products: [],
            pagination: { page, limit, totalCount: 0, totalPages: 0 },
          };
        }
      }

      // Subcategory filter
      if (subcategory) {
        const slugs = subcategory.split(",").filter(Boolean);
        const subs = await db.query.subCategory.findMany({
          where: inArray(subCategory.slug, slugs),
        });
        if (subs.length > 0) {
          conditions.push(
            inArray(
              product.subCategoryId,
              subs.map((s) => s.id),
            ),
          );
        }
      }

      // Brand filter — filter by product-level brand
      if (brandSlug) {
        const slugs = brandSlug.split(",").filter(Boolean);
        const brands = await db.query.brand.findMany({
          where: inArray(brand.slug, slugs),
        });
        if (brands.length > 0) {
          const brandIds = brands.map((b) => b.id);
          conditions.push(inArray(product.brandId, brandIds));
        } else {
          return {
            products: [],
            pagination: { page, limit, totalCount: 0, totalPages: 0 },
          };
        }
      }

      // Price filters
      if (minPrice) conditions.push(gte(product.price, minPrice));
      if (maxPrice) conditions.push(lte(product.price, maxPrice));

      // In-stock filter
      if (inStockStr === "true") conditions.push(eq(product.inStock, true));

      // Search
      if (search) conditions.push(ilike(product.name, `%${search}%`));

      const whereClause =
        conditions.length > 0 ? and(...conditions) : undefined;

      // Sort
      const getOrderBy = () => {
        switch (sort) {
          case "price-asc":
          case "price_asc":
            return [asc(product.price)];
          case "price-desc":
          case "price_desc":
            return [desc(product.price)];
          case "name-asc":
          case "name_asc":
            return [asc(product.name)];
          case "name-desc":
          case "name_desc":
            return [desc(product.name)];
          case "newest":
          default:
            return [desc(product.createdAt)];
        }
      };

      const [products, countResult] = await Promise.all([
        db.query.product.findMany({
          where: whereClause,
          with: {
            category: { columns: { slug: true, name: true } },
            subCategory: { columns: { name: true } },
            brand: {
              columns: { id: true, name: true, slug: true, logo: true },
            },
            images: true,
            variants: {
              columns: {
                catalogVariantId: true,
                exchangeEnabled: true,
                exchangeCreditAmount: true,
                id: true,
                isActive: true,
                price: true,
                productId: true,
                sourceVariantPriceId: true,
                variantType: true,
                visibilityRole: true,
              },
              with: {
                catalogVariant: {
                  columns: {
                    brandId: true,
                    configurationState: true,
                    coreProductId: true,
                    isActive: true,
                  },
                },
              },
            },
          },
          orderBy: getOrderBy(),
          limit,
          offset,
        }),
        db.select({ count: count() }).from(product).where(whereClause),
      ]);

      const totalCount = countResult[0]?.count || 0;

      // Batch-fetch review stats for all returned products
      const productIds = products.map((p) => p.id);
      const reviewStatsMap: Record<
        number,
        { averageRating: number; totalReviews: number }
      > = {};
      if (productIds.length > 0) {
        const reviewRows = await db
          .select({
            productId: productReview.productId,
            averageRating: avg(productReview.rating),
            totalReviews: count(productReview.id),
          })
          .from(productReview)
          .where(inArray(productReview.productId, productIds))
          .groupBy(productReview.productId);

        for (const row of reviewRows) {
          reviewStatsMap[row.productId] = {
            averageRating: row.averageRating
              ? parseFloat(row.averageRating)
              : 0,
            totalReviews: row.totalReviews || 0,
          };
        }
      }

      // Batch-fetch seller counts (how many distinct product listings share the same coreProductId)
      const coreProductIds = products
        .map((p) => p.coreProductId)
        .filter((id): id is number => id != null);
      const sellerCountMap: Record<number, number> = {};
      if (coreProductIds.length > 0) {
        const uniqueCoreIds = [...new Set(coreProductIds)];
        const sellerRows = await db
          .select({
            coreProductId: product.coreProductId,
            sellerCount: count(product.id),
          })
          .from(product)
          .where(inArray(product.coreProductId, uniqueCoreIds))
          .groupBy(product.coreProductId);

        for (const row of sellerRows) {
          if (row.coreProductId != null) {
            sellerCountMap[row.coreProductId] = row.sellerCount || 0;
          }
        }
      }

      // Serialize products with proper price conversion + enrichments
      const serializedProducts = products.map((p) => {
        // Compute lowest variant price from the included variants
        const activeVariants = (p.variants || []).filter(
          (v) => v.isActive !== false,
        );
        const variantPrices = activeVariants
          .map((v) => parseFloat(v.price) || 0)
          .filter((price) => price > 0);
        const lowestVariantPrice =
          variantPrices.length > 0 ? Math.min(...variantPrices) : 0;
        const basePrice = parseFloat(p.price) || 0;
        const effectivePrice =
          lowestVariantPrice > 0 ? lowestVariantPrice : basePrice;
        const isLpg = p.category?.slug === "lpg";
        const cylinderPricing = isLpg ? getReferenceCylinderPricing(p) : null;

        // Destructure to exclude variants from the response
        const { variants: _variants, ...productData } = p;

        return {
          ...productData,
          canExchange: cylinderPricing?.exchangeAvailable ?? false,
          cylinderSale: cylinderPricing
            ? {
                supportsNew: cylinderPricing.supportsNew,
                exchangeAvailable: cylinderPricing.exchangeAvailable,
              }
            : null,
          referencePricing: cylinderPricing
            ? {
                newFrom: cylinderPricing.newFrom,
                exchangeFrom: cylinderPricing.exchangeFrom,
              }
            : null,
          price: effectivePrice,
          reviewStats: reviewStatsMap[p.id] || {
            averageRating: 0,
            totalReviews: 0,
          },
          sellerCount: p.coreProductId
            ? sellerCountMap[p.coreProductId] || 0
            : 0,
        };
      });

      return {
        products: serializedProducts,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages: Math.ceil(totalCount / limit),
        },
      };
    }),

  /** Search products by name (quick search, max 10) */
  searchProducts: publicProcedure
    .route({
      method: "GET",
      path: "/customer/products/search",
      tags: ["Customer"],
      summary: "Quick search products",
    })
    .input(z.object({ query: z.string() }))
    .handler(async ({ input }) => {
      if (!input.query.trim()) return { products: [] };
      const results = await db.query.product.findMany({
        where: and(
          ilike(product.name, `%${input.query}%`),
          ...getWebViewProductConditions(),
        ),
        with: { category: { columns: { name: true, slug: true } } },
        limit: 10,
      });
      const serializedResults = results.map((p) => ({
        ...p,
        price: parseFloat(p.price),
      }));
      return { products: serializedResults };
    }),

  /** Get product by slug with all relations */
  getProductDetails: publicProcedure
    .route({
      method: "GET",
      path: "/customer/products/{slug}",
      tags: ["Customer"],
      summary: "Get product details by slug",
    })
    .input(z.object({ slug: z.string() }))
    .handler(async ({ input }) => {
      const found = await db.query.product.findFirst({
        where: and(
          eq(product.slug, input.slug),
          ...getWebViewProductConditions({ allowUnlisted: true }),
        ),
        with: {
          category: { columns: { name: true, slug: true } },
          subCategory: { columns: { name: true, slug: true } },
          brand: { columns: { id: true, name: true, slug: true, logo: true } },
          images: true,
          variantPrices: true,
          coreProduct: PRODUCT_CODE_RELATIONS.coreProduct,
        },
      });
      if (!found)
        throw new ORPCError("NOT_FOUND", { message: "Product not found" });

      const isAdminReference = found.creatorSource === "admin";
      const variantRows = await db.query.productVariant.findMany({
        where: eq(productVariant.productId, found.id),
        with: {
          sourceVariantOption: true,
          catalogVariant: {
            columns: {
              brandId: true,
              configurationState: true,
              coreProductId: true,
              isActive: true,
            },
          },
        },
        orderBy: [asc(productVariant.sortOrder)],
      });
      if (
        isAdminReference &&
        !isAdminReferenceProductComplete({ ...found, variants: variantRows })
      ) {
        throw new ORPCError("NOT_FOUND", { message: "Product not found" });
      }
      const variants = variantRows.filter((variant) =>
        isAdminReference
          ? isOpenOrderReferenceSelectionEligible({
              product: found,
              variant,
            })
          : variant.variantType === "retail" || variant.variantType == null,
      );
      if (variants.length === 0) {
        throw new ORPCError("NOT_FOUND", { message: "Product not found" });
      }

      // Serialize product and variants with proper price conversion
      const {
        variantPrices: _variantPrices,
        coreProduct: _coreProduct,
        ...foundData
      } = found;
      const foundSerialized = {
        ...foundData,
        price: parseFloat(found.price),
      };
      const variantsSerialized = variants.map((variant) => {
        const {
          catalogVariant: _catalogVariant,
          sourceVariantOption: _sourceVariantOption,
          ...variantData
        } = variant;
        const newUnitPrice = Number(
          getReferenceVariantUnitPrice(variant, found.variantPrices),
        );
        const exchangeEnabled = Boolean(variant.exchangeEnabled);
        const exchangeCreditAmount = exchangeEnabled
          ? Math.min(
              newUnitPrice,
              Math.max(0, Number(variant.exchangeCreditAmount ?? 0)),
            )
          : 0;
        return {
          ...variantData,
          productCodes: saleModeProductCodes({ product: found, variant }),
          price: newUnitPrice,
          cylinderSale:
            found.isReturnablePack || exchangeEnabled
              ? {
                  exchangeEnabled,
                  exchangeCreditAmount,
                  defaultMode: exchangeEnabled
                    ? ("exchange" as const)
                    : ("new" as const),
                  newUnitPrice,
                  effectiveExchangeUnitPrice: Math.max(
                    0,
                    newUnitPrice - exchangeCreditAmount,
                  ),
                }
              : null,
        };
      });

      const [reviewStats, soldStats] = await Promise.all([
        db
          .select({
            averageRating: avg(productReview.rating),
            totalReviews: count(productReview.id),
          })
          .from(productReview)
          .where(eq(productReview.productId, found.id)),
        db
          .select({ soldOrderCount: countDistinct(orderItem.orderId) })
          .from(orderItem)
          .innerJoin(order, eq(order.id, orderItem.orderId))
          .where(
            and(
              eq(orderItem.productId, found.id),
              eq(order.status, "delivered"),
            ),
          ),
      ]);

      return {
        product: foundSerialized,
        variants: variantsSerialized,
        reviewStats: {
          averageRating: reviewStats[0]?.averageRating
            ? parseFloat(reviewStats[0].averageRating)
            : 0,
          totalReviews: reviewStats[0]?.totalReviews || 0,
        },
        soldOrderCount: Number(soldStats[0]?.soldOrderCount ?? 0),
      };
    }),

  /** Get reviews for a product */
  getProductReviews: publicProcedure
    .route({
      method: "GET",
      path: "/customer/products/{productId}/reviews",
      tags: ["Customer"],
      summary: "Get reviews for a product",
    })
    .input(z.object({ productId: z.number() }))
    .handler(async ({ input }) => {
      const reviews = await db.query.productReview.findMany({
        where: eq(productReview.productId, input.productId),
        with: {
          user: { columns: { id: true, name: true, image: true } },
        },
        orderBy: [desc(productReview.createdAt)],
      });

      const stats = await db
        .select({
          averageRating: avg(productReview.rating),
          totalReviews: count(productReview.id),
        })
        .from(productReview)
        .where(eq(productReview.productId, input.productId));

      return {
        reviews,
        stats: {
          averageRating: stats[0]?.averageRating
            ? parseFloat(stats[0].averageRating)
            : 0,
          totalReviews: stats[0]?.totalReviews || 0,
        },
      };
    }),

  // ── Categories ───────────────────────────────────────────────

  /** Get all active categories with subcategories */
  getActiveCategories: publicProcedure
    .route({
      method: "GET",
      path: "/customer/categories",
      tags: ["Customer"],
      summary: "Get active categories",
    })
    .handler(async () => {
      const categories = await db.query.category.findMany({
        where: eq(category.isActive, true),
        with: { subCategory: true },
        orderBy: [asc(category.displayOrder)],
      });
      return { categories };
    }),

  /** Get category by slug */
  getCategoryBySlug: publicProcedure
    .route({
      method: "GET",
      path: "/customer/categories/{slug}",
      tags: ["Customer"],
      summary: "Get category by slug",
    })
    .input(z.object({ slug: z.string() }))
    .handler(async ({ input }) => {
      const found = await db.query.category.findFirst({
        where: and(eq(category.slug, input.slug), eq(category.isActive, true)),
        with: { subCategory: true },
      });
      if (!found)
        throw new ORPCError("NOT_FOUND", { message: "Category not found" });
      return { category: found };
    }),

  /** Get categories with their products (for home page) */
  getCategoriesWithProducts: publicProcedure
    .route({
      method: "GET",
      path: "/customer/categories/with-products",
      tags: ["Customer"],
      summary: "Get categories with products for home page",
    })
    .input(z.object({ limit: z.number().min(1).max(20).default(4) }).optional())
    .handler(async ({ input }) => {
      const prodLimit = input?.limit ?? 4;
      const categories = await db.query.category.findMany({
        where: eq(category.isActive, true),
        orderBy: homeCategoryOrder,
      });

      const result = await Promise.all(
        categories.map(async (cat) => {
          const products = await db.query.product.findMany({
            where: and(
              eq(product.categoryId, cat.id),
              eq(product.inStock, true),
              eq(product.creatorSource, "admin"),
              isNotNull(product.coreProductId),
              isNotNull(product.brandId),
              ...getWebViewProductConditions(),
            ),
            with: {
              category: { columns: { name: true, slug: true } },
              brand: {
                columns: { id: true, name: true, slug: true, logo: true },
              },
              variants: {
                columns: {
                  catalogVariantId: true,
                  exchangeEnabled: true,
                  exchangeCreditAmount: true,
                  id: true,
                  isActive: true,
                  price: true,
                  productId: true,
                  sourceVariantPriceId: true,
                  sourceVariantOptionId: true,
                  variantType: true,
                  visibilityRole: true,
                },
                with: {
                  catalogVariant: {
                    columns: {
                      brandId: true,
                      configurationState: true,
                      coreProductId: true,
                      isActive: true,
                    },
                  },
                },
              },
              variantPrices: {
                columns: {
                  brandId: true,
                  consumerPrice: true,
                  id: true,
                  isActive: true,
                  variantOptionId: true,
                },
              },
            },
            orderBy: [desc(product.createdAt)],
          });
          const completeProducts = products
            .filter((productRow) => isAdminReferenceProductComplete(productRow))
            .slice(0, prodLimit);

          // Batch-fetch review stats
          const pIds = completeProducts.map((p) => p.id);
          const reviewStatsMap: Record<
            number,
            { averageRating: number; totalReviews: number }
          > = {};
          if (pIds.length > 0) {
            const reviewRows = await db
              .select({
                productId: productReview.productId,
                averageRating: avg(productReview.rating),
                totalReviews: count(productReview.id),
              })
              .from(productReview)
              .where(inArray(productReview.productId, pIds))
              .groupBy(productReview.productId);
            for (const row of reviewRows) {
              reviewStatsMap[row.productId] = {
                averageRating: row.averageRating
                  ? parseFloat(row.averageRating)
                  : 0,
                totalReviews: row.totalReviews || 0,
              };
            }
          }

          // Batch-fetch seller counts
          const coreIds = completeProducts
            .map((p) => p.coreProductId)
            .filter((id): id is number => id != null);
          const sellerCountMap: Record<number, number> = {};
          if (coreIds.length > 0) {
            const uniqueCoreIds = [...new Set(coreIds)];
            const sellerRows = await db
              .select({
                coreProductId: product.coreProductId,
                sellerCount: count(product.id),
              })
              .from(product)
              .where(inArray(product.coreProductId, uniqueCoreIds))
              .groupBy(product.coreProductId);
            for (const row of sellerRows) {
              if (row.coreProductId != null) {
                sellerCountMap[row.coreProductId] = row.sellerCount || 0;
              }
            }
          }

          // Serialize products with enrichments (compute min variant price in JS)
          const serializedProducts = completeProducts.map((p) => {
            const activeVariants = (p.variants || []).filter(
              (v) => v.isActive !== false,
            );
            const variantPrices = activeVariants
              .map((v) => parseFloat(v.price) || 0)
              .filter((price) => price > 0);
            const lowestVariantPrice =
              variantPrices.length > 0 ? Math.min(...variantPrices) : 0;
            const basePrice = parseFloat(p.price) || 0;
            const effectivePrice =
              lowestVariantPrice > 0 ? lowestVariantPrice : basePrice;
            const isLpg = p.category?.slug === "lpg";
            const cylinderPricing = isLpg
              ? getReferenceCylinderPricing(p)
              : null;

            const {
              variantPrices: _variantPrices,
              variants: _variants,
              ...productData
            } = p;
            return {
              ...productData,
              canExchange: cylinderPricing?.exchangeAvailable ?? false,
              cylinderSale: cylinderPricing
                ? {
                    supportsNew: cylinderPricing.supportsNew,
                    exchangeAvailable: cylinderPricing.exchangeAvailable,
                  }
                : null,
              referencePricing: cylinderPricing
                ? {
                    newFrom: cylinderPricing.newFrom,
                    exchangeFrom: cylinderPricing.exchangeFrom,
                  }
                : null,
              price: effectivePrice,
              reviewStats: reviewStatsMap[p.id] || {
                averageRating: 0,
                totalReviews: 0,
              },
              sellerCount: p.coreProductId
                ? sellerCountMap[p.coreProductId] || 0
                : 0,
            };
          });
          return {
            ...cat,
            products: serializedProducts,
            totalProducts: serializedProducts.length,
          };
        }),
      );

      return { categories: result.filter((c) => c.products.length > 0) };
    }),

  /** Get curated customer home tabs with products */
  getHomeProductTabs: consumerProcedure
    .route({
      method: "GET",
      path: "/customer/home-product-tabs",
      tags: ["Customer"],
      summary: "Get curated home product tabs",
    })
    .handler(async () => {
      const tabs = await db.query.customerHomeTab.findMany({
        where: eq(customerHomeTab.isActive, true),
        orderBy: [asc(customerHomeTab.displayOrder), asc(customerHomeTab.id)],
        with: {
          products: {
            where: eq(customerHomeTabProduct.isActive, true),
            orderBy: [
              asc(customerHomeTabProduct.displayOrder),
              asc(customerHomeTabProduct.id),
            ],
          },
        },
      });

      return {
        tabs: tabs
          .map((tab) => ({
            ...tab,
            products: tab.products.map((item) => ({
              ...item,
              price: Number(item.price),
            })),
          }))
          .filter((tab) => tab.products.length > 0),
      };
    }),

  /** Get subcategories by category slug */
  getSubcategoriesByCategory: publicProcedure
    .route({
      method: "GET",
      path: "/customer/categories/{slug}/subcategories",
      tags: ["Customer"],
      summary: "Get subcategories by category slug",
    })
    .input(z.object({ slug: z.string() }))
    .handler(async ({ input }) => {
      const cat = await db.query.category.findFirst({
        where: and(eq(category.slug, input.slug), eq(category.isActive, true)),
        columns: { id: true },
      });
      if (!cat) return { subcategories: [] };

      const subcategories = await db.query.subCategory.findMany({
        where: and(
          eq(subCategory.categoryId, cat.id),
          eq(subCategory.isActive, true),
        ),
        orderBy: [asc(subCategory.displayOrder)],
      });
      return { subcategories };
    }),

  // ── Brands ───────────────────────────────────────────────────

  /** Get active brands */
  getActiveBrands: publicProcedure
    .route({
      method: "GET",
      path: "/customer/brands",
      tags: ["Customer"],
      summary: "Get active brands",
    })
    .handler(async () => {
      const brands = await db.query.brand.findMany({
        where: globalCatalogOnly(brand),
        orderBy: [asc(brand.displayOrder)],
      });
      return { brands };
    }),

  /** Active brands a buyer finds products for, in the admin's order */
  getBrandsWithProducts: publicProcedure
    .route({
      method: "GET",
      path: "/customer/brands/with-products",
      tags: ["Customer"],
      summary: "Get brands with products for home page",
    })
    .handler(async () => {
      const products = await db.query.product.findMany({
        where: and(
          eq(product.inStock, true),
          eq(product.creatorSource, "admin"),
          isNotNull(product.coreProductId),
          isNotNull(product.brandId),
          ...getWebViewProductConditions(),
        ),
        with: {
          variants: { with: { catalogVariant: true } },
          variantPrices: true,
        },
      });
      const brandIds = products
        .filter((row) => isAdminReferenceProductComplete(row))
        .flatMap((row) => row.brandId ?? []);
      if (brandIds.length === 0) return { brands: [] };

      const brands = await db.query.brand.findMany({
        where: and(
          eq(brand.isActive, true),
          globalCatalogOnly(brand),
          inArray(brand.id, brandIds),
        ),
        columns: { id: true, name: true, slug: true },
        // Brands without a number last, like the categories.
        orderBy: [
          asc(sql`${brand.displayOrder} = 0`),
          asc(brand.displayOrder),
          asc(brand.name),
        ],
      });
      return { brands };
    }),

  // ── Orders (authenticated customer) ──────────────────────────

  /** Categories the buyer ordered from, the one in most orders first */
  getMyCategories: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/my-categories",
      tags: ["Customer"],
      summary: "Get the categories the customer orders most",
    })
    .handler(async ({ context }) => {
      const orders = countDistinct(order.id);
      const rows = await db
        .select({ slug: category.slug, orders })
        .from(orderItem)
        .innerJoin(order, eq(orderItem.orderId, order.id))
        .innerJoin(product, eq(orderItem.productId, product.id))
        .innerJoin(category, eq(product.categoryId, category.id))
        .where(
          and(
            eq(order.userId, context.session.user.id),
            ne(order.status, "cancelled"),
          ),
        )
        .groupBy(category.id, category.slug, category.displayOrder)
        .orderBy(desc(orders), ...homeCategoryOrder);
      return { slugs: rows.map((row) => row.slug) };
    }),

  /** Get customer's orders */
  getMyOrders: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/orders",
      tags: ["Customer"],
      summary: "Get customer orders",
    })
    .handler(async ({ context }) => {
      const userId = context.session.user.id;
      const orders = await db.query.order.findMany({
        where: and(eq(order.userId, userId), eq(order.isOpenOrder, false)),
        with: { items: true },
        orderBy: [desc(order.createdAt)],
      });
      return {
        orders: await Promise.all(
          orders.map(async (entry) => ({
            ...entry,
            journey: await loadConsumerOrderJourney(entry),
          })),
        ),
      };
    }),

  /** Get order details by order number */
  getOrderByNumber: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/orders/{orderNumber}",
      tags: ["Customer"],
      summary: "Get order by order number",
    })
    .input(z.object({ orderNumber: z.string(), shopId: z.string().min(1).optional() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const found = await db.query.order.findFirst({
        where: and(
          eq(order.orderNumber, input.orderNumber),
          eq(order.userId, userId),
          eq(order.isOpenOrder, false),
          input.shopId ? eq(order.shopId, input.shopId) : undefined,
          input.shopId ? eq(order.orderType, "b2c") : undefined,
        ),
        with: { items: true },
      });
      if (!found)
        throw new ORPCError("NOT_FOUND", { message: "Order not found" });

      const [journey, paymentReference] = await Promise.all([
        loadConsumerOrderJourney(found),
        buyerPaymentReference(found.id),
      ]);
      return {
        order: found,
        journey,
        paymentReference,
        deliveryInfo: journey.delivery.status
          ? {
              status: journey.delivery.status,
              otp: journey.delivery.otp,
              mode: journey.delivery.mode,
              pickupLocation: journey.pickupLocation,
            }
          : null,
      };
    }),

  /** Get order status (order + payment info) */
  getOrderStatus: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/orders/{orderId}/status",
      tags: ["Customer"],
      summary: "Get order status with payment",
    })
    .input(z.object({ orderId: z.number() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const [orderData] = await db
        .select()
        .from(order)
        .where(
          and(
            eq(order.id, input.orderId),
            eq(order.userId, userId),
            eq(order.isOpenOrder, false),
          ),
        )
        .limit(1);

      if (!orderData)
        throw new ORPCError("NOT_FOUND", { message: "Order not found" });

      const [paymentData] = await db
        .select()
        .from(payment)
        .where(eq(payment.orderId, input.orderId))
        .limit(1);

      return { order: orderData, payment: paymentData || null };
    }),

  /** Get active order (not delivered/cancelled) */
  getActiveOrder: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/orders/active",
      tags: ["Customer"],
      summary: "Get active order",
    })
    .handler(async ({ context }) => {
      const userId = context.session.user.id;
      const activeOrder = await db.query.order.findFirst({
        where: sql`${order.userId} = ${userId} AND ${order.isOpenOrder} = false AND ${order.status} NOT IN ('delivered', 'cancelled', 'returned')`,
        with: { items: true },
        orderBy: [desc(order.createdAt)],
      });
      if (!activeOrder) {
        return { order: null, deliveryInfo: null };
      }

      const journey = await loadConsumerOrderJourney(activeOrder);
      return {
        order: activeOrder,
        journey,
        deliveryInfo: journey.delivery.status
          ? {
              status: journey.delivery.status,
              otp: journey.delivery.otp,
              mode: journey.delivery.mode,
              pickupLocation: journey.pickupLocation,
            }
          : null,
      };
    }),

  /** Active retail orders placed by this customer with one store. */
  getStoreActiveOrders: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/stores/{shopId}/active-orders",
      tags: ["Customer"],
      summary: "Get active orders for a store",
    })
    .input(
      z.object({
        shopId: z.string().min(1),
        page: z.number().int().min(1).default(1),
      }),
    )
    .handler(async ({ context, input }) => {
      const where = and(
        eq(order.userId, context.session.user.id),
        eq(order.shopId, input.shopId),
        eq(order.orderType, "b2c"),
        eq(order.isOpenOrder, false),
        sql`${order.status} NOT IN ('delivered', 'cancelled', 'returned')`,
      );
      const [orders, totals] = await Promise.all([
        db
          .select({
            orderNumber: order.orderNumber,
            status: order.status,
            createdAt: order.createdAt,
            total: order.total,
          })
          .from(order)
          .where(where)
          .orderBy(desc(order.createdAt), desc(order.id))
          .limit(20)
          .offset((input.page - 1) * 20),
        db.select({ total: count() }).from(order).where(where),
      ]);
      return {
        orders,
        total: totals[0]?.total ?? 0,
        page: input.page,
        pageSize: 20,
      };
    }),

  // ── Cart (authenticated customer) ────────────────────────────

  /** Get current cart */
  getCart: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/cart",
      tags: ["Customer"],
      summary: "Get current cart",
    })
    .handler(({ context }) => loadCustomerCart(context.session.user.id)),

  /** Products the consumer saved to buy later. */
  getSavedItems: consumerProcedure
    .route({
      method: "GET",
      path: "/customer/saved-items",
      tags: ["Customer"],
      summary: "Get saved items",
    })
    .handler(({ context }) => loadSavedItems(context.session.user.id)),

  /** Which product sizes the consumer has already saved. */
  getSavedItemKeys: consumerProcedure
    .route({
      method: "GET",
      path: "/customer/saved-items/keys",
      tags: ["Customer"],
      summary: "Get saved item keys",
    })
    .handler(async ({ context }) => {
      const items = await db
        .select({
          productId: savedItem.productId,
          variantId: savedItem.variantId,
          shopId: savedItem.shopId,
          cylinderSaleMode: savedItem.cylinderSaleMode,
        })
        .from(savedItem)
        .where(eq(savedItem.consumerId, context.session.user.id));
      return { items };
    }),

  /** Retailer storefronts the consumer follows. */
  getFollowedStores: consumerProcedure
    .route({
      method: "GET",
      path: "/customer/followed-stores",
      tags: ["Customer"],
      summary: "Get followed stores",
    })
    .handler(async ({ context }) => {
      const follows = await db
        .select({
          shopId: shopFollower.shopId,
          followedAt: shopFollower.createdAt,
          name: user.name,
          shopName: user.shopName,
          shopSlug: user.shopSlug,
          shopLogo: user.shopLogo,
          image: user.image,
        })
        .from(shopFollower)
        .innerJoin(user, eq(user.id, shopFollower.shopId))
        .where(
          and(
            eq(shopFollower.consumerId, context.session.user.id),
            eq(user.role, "shop_owner"),
            eq(user.sellerStatus, "approved"),
          ),
        )
        .orderBy(desc(shopFollower.createdAt));

      const shopIds = follows.map((row) => row.shopId);
      const [shopCodes, followerCounts] = await Promise.all([
        sellerCodes(shopIds),
        shopIds.length === 0
          ? Promise.resolve(
              [] as Array<{ shopId: string; count: number }>,
            )
          : db
              .select({
                shopId: shopFollower.shopId,
                count: count(),
              })
              .from(shopFollower)
              .where(inArray(shopFollower.shopId, shopIds))
              .groupBy(shopFollower.shopId),
      ]);
      const followerCountByShop = new Map(
        followerCounts.map((row) => [row.shopId, row.count]),
      );

      return {
        stores: follows.map((row) => ({
          shopId: row.shopId,
          storeId: shopCodes.get(row.shopId) ?? row.shopSlug,
          name: row.shopName || row.name,
          slug: row.shopSlug,
          image: row.shopLogo || row.image,
          followerCount: followerCountByShop.get(row.shopId) ?? 0,
          followedAt: row.followedAt,
        })),
      };
    }),

  // ── Profile (authenticated customer) ─────────────────────────

  /** Get customer profile */
  getProfile: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/profile",
      tags: ["Customer"],
      summary: "Get customer profile",
    })
    .handler(async ({ context }) => {
      const userId = context.session.user.id;

      const [userData] = await db
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          phoneNumber: user.phoneNumber,
          image: user.image,
          createdAt: user.createdAt,
        })
        .from(user)
        .where(eq(user.id, userId))
        .limit(1);

      if (!userData) return { profile: null };

      const [profileData] = await db
        .select()
        .from(userProfile)
        .where(eq(userProfile.userId, userId))
        .limit(1);

      // This row only changes when the password does.
      const passwordAccount = await db.query.account.findFirst({
        where: and(
          eq(account.userId, userId),
          eq(account.providerId, "credential"),
        ),
        columns: { password: true, updatedAt: true },
      });

      return {
        profile: {
          id: userData.id,
          consumerNumber: consumerNumber(userData.id),
          name: userData.name,
          email: userData.email,
          image: userData.image,
          joinedAt: userData.createdAt,
          businessName: profileData?.businessName || null,
          ownerName: profileData?.ownerName || userData.name || null,
          phoneNumber: profileData?.phoneNumber || userData.phoneNumber || null,
          vatNumber: profileData?.vatNumber || null,
          address: profileData?.address || null,
          facebook: profileData?.facebook || null,
          instagram: profileData?.instagram || null,
          whatsapp: profileData?.whatsapp || userData.phoneNumber || null,
          passwordChangedAt: passwordAccount?.password
            ? passwordAccount.updatedAt
            : null,
        },
      };
    }),

  // ── Addresses (authenticated customer) ───────────────────────

  /** Get customer addresses */
  getMyAddresses: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/addresses",
      tags: ["Customer"],
      summary: "Get customer addresses",
    })
    .handler(async ({ context }) => {
      const userId = context.session.user.id;
      const addresses = await db.query.address.findMany({
        where: eq(address.userId, userId),
        orderBy: [desc(address.isDefault), desc(address.createdAt)],
      });
      const tabs = pickProfileAddresses(addresses);
      return {
        addresses: addresses.map((row) => ({
          ...row,
          /** The profile page's tab that holds it. */
          slot:
            row === tabs.home
              ? ("home" as const)
              : row === tabs.delivery
                ? ("delivery" as const)
                : null,
        })),
      };
    }),

  // ── Announcements ────────────────────────────────────────────

  /** Get active announcements */
  getAnnouncements: publicProcedure
    .route({
      method: "GET",
      path: "/customer/announcements",
      tags: ["Customer"],
      summary: "Get active announcements",
    })
    .handler(async () => {
      const items = await db.query.announcement.findMany({
        where: eq(announcement.active, true),
      });
      return { announcements: items };
    }),

  // ── Estimates ─────────────────────────────────────────────────

  /** Get customer's visible estimates */
  getEstimatesByCustomer: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/estimates",
      tags: ["Customer"],
      summary: "Get customer estimates",
    })
    .handler(async ({ context }) => {
      const userId = context.session.user.id;

      // Sent to the buyer, and kept after they accept or reject it.
      const estimates = await db.query.estimate.findMany({
        where: receiverVisibleCondition(userId),
        with: {
          // "Product - Brand", LPG Type and Product ID (client 2026-12-13).
          items: { with: ESTIMATE_LINE_WITH },
          salesman: {
            columns: {
              id: true,
              name: true,
              email: true,
            },
          },
          // The wholesaler that sent it (retailer Purchase Management, 2026-12-14).
          warehouse: {
            columns: {
              id: true,
              name: true,
              warehouseName: true,
              phoneNumber: true,
            },
          },
        },
        orderBy: [desc(estimate.createdAt)],
      });

      return {
        estimates: estimates.map((row) => ({
          ...row,
          items: row.items.map(toEstimateLine),
        })),
      };
    }),

  /** Get single estimate by ID */
  getEstimateById: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/estimates/{id}",
      tags: ["Customer"],
      summary: "Get estimate by ID",
    })
    .input(z.object({ id: z.number() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      const estimateData = await db.query.estimate.findFirst({
        where: eq(estimate.id, input.id),
        with: {
          items: { with: ESTIMATE_LINE_WITH },
          customer: {
            columns: {
              id: true,
              name: true,
              email: true,
              phoneNumber: true,
              shopName: true,
            },
          },
          salesman: {
            columns: {
              id: true,
              name: true,
              email: true,
            },
          },
          warehouse: {
            columns: {
              id: true,
              name: true,
              warehouseName: true,
              phoneNumber: true,
            },
          },
        },
      });

      if (!estimateData) {
        throw new ORPCError("NOT_FOUND", { message: "Estimate not found" });
      }

      // Verify access: must be customer, salesman, or admin
      const isCustomer = estimateData.customerId === userId;
      const isCreator = estimateData.salesmanId === userId;
      const isAdmin = context.session.user.role === "admin";

      if (!isCustomer && !isCreator && !isAdmin) {
        throw new ORPCError("FORBIDDEN", {
          message: "Not authorized to view this estimate",
        });
      }

      // Customers see estimates once sent, and after accepting or rejecting.
      if (isCustomer && !isCreator && !isAdmin) {
        const visible =
          ["sent", "approved", "converted"].includes(estimateData.status) ||
          (estimateData.status === "rejected" && estimateData.sentAt != null);
        if (!visible) {
          throw new ORPCError("NOT_FOUND", { message: "Estimate not found" });
        }
      }

      // Order Reference: the order it became.
      const convertedOrder = estimateData.convertedOrderId
        ? await db.query.order.findFirst({
            where: eq(order.id, estimateData.convertedOrderId),
            columns: { id: true, orderNumber: true },
          })
        : undefined;

      return {
        estimate: {
          ...estimateData,
          items: estimateData.items.map(toEstimateLine),
          orderReference: convertedOrder ?? null,
          // Reference: the supplier's salesman (client 2026-12-18).
          reference: await estimateReference(estimateData),
        },
      };
    }),

  // ── Estimated Delivery Cost ──────────────────────────────────

  /** Get estimated delivery cost based on area */
  getEstimatedDeliveryCost: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/delivery-cost",
      tags: ["Customer"],
      summary: "Get estimated delivery cost",
    })
    .input(z.object({ area: z.string().optional() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      // Get cart to calculate total weight
      const userCart = await db.query.cart.findFirst({
        where: eq(cart.userId, userId),
        with: {
          items: {
            with: { product: true, variant: true },
          },
        },
      });

      if (!userCart || userCart.items.length === 0) {
        return { deliveryCost: 0 };
      }

      let totalWeightKg = 0;
      for (const item of userCart.items) {
        const weightPerUnit = item.variant
          ? Number(item.variant.weightKg)
          : parseWeightFromSize(item.product?.size ?? null);
        totalWeightKg += weightPerUnit * item.quantity;
      }

      const deliveryCost = await calculateDeliveryCost(
        totalWeightKg,
        input.area,
      );

      return { deliveryCost };
    }),

  // ── Checkout ─────────────────────────────────────────────────

  /** Price the direct retailer cart with seller checkout rules. */
  getCheckoutQuote: consumerProcedure
    .route({
      method: "GET",
      path: "/customer/checkout/quote",
      tags: ["Customer"],
      summary: "Get a server-authoritative checkout quote",
    })
    .input(
      checkoutSelectionSchema.extend({
        area: z.string().optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const quoteContext = await getRetailCheckoutQuoteContext(
        context.session.user.id,
      );
      const [configuration, promotion, appliedOffer] =
        await Promise.all([
          getSellerCheckoutConfiguration(quoteContext.sellerId),
          getCheckoutPromotionRecord({
            sellerId: quoteContext.sellerId,
            code: input.promotionCode,
          }),
          // The offer placing the order takes off, shown before it is
          // placed (client 2026-12-20, item 16). An offer for one area is
          // only known once the order's location is.
          evaluateRetailerOffer({
            shopId: quoteContext.sellerId,
            lines: quoteContext.offerLines,
            customerKey: `consumer:${context.session.user.id}`,
          }),
        ]);
      if (
        (input.deliveryMode === "self_pickup" &&
          !configuration.allowSelfPickup) ||
        (input.deliveryMode === "courier" && !configuration.allowCourier)
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message: "The selected delivery method is not available",
        });
      }

      const deliveryFees = await getRetailDeliveryFees({
        area: input.area,
        configuration,
        deliveryMode: input.deliveryMode,
        lines: quoteContext.offerLines,
        totalWeightKg: quoteContext.totalWeightKg,
      });

      try {
        const quote = buildCheckoutQuote({
          audience: "retail",
          sellerId: quoteContext.sellerId,
          lines: quoteContext.lines,
          deliveryMode: input.deliveryMode,
          paymentPlan: input.paymentPlan,
          partialAmount: input.partialAmount,
          allowRetailDeposits: configuration.allowRetailDeposits,
          ...deliveryFees,
          taxPercentage: configuration.taxPercentage,
          promotion,
        });
        const offerDiscount = Math.min(
          appliedOffer?.discountAmount ?? 0,
          quote.totals.grandTotal,
        );
        return {
          quote,
          appliedOffer: appliedOffer
            ? { name: appliedOffer.name, discountAmount: offerDiscount }
            : null,
          totalAfterOffer: Math.max(0, quote.totals.grandTotal - offerDiscount),
          availableDeliveryModes: {
            selfPickup: configuration.allowSelfPickup,
            courier: configuration.allowCourier,
          },
          allowPartialPayment: configuration.allowRetailDeposits,
          taxPercentage: configuration.taxPercentage,
        };
      } catch (error) {
        throw new ORPCError("BAD_REQUEST", {
          message:
            error instanceof Error
              ? error.message
              : "Unable to calculate checkout totals",
        });
      }
    }),

  // ── Support Tickets ──────────────────────────────────────────

  /** Get customer's support tickets */
  getCustomerTickets: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/tickets",
      tags: ["Customer"],
      summary: "Get customer support tickets",
    })
    .input(
      z
        .object({
          page: z.number().min(1).default(1),
          limit: z.number().min(1).max(50).default(10),
          status: z.string().optional(),
        })
        .optional(),
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const page = input?.page ?? 1;
      const limit = input?.limit ?? 10;
      const offset = (page - 1) * limit;

      const conditions = [eq(supportTicket.customerId, userId)];

      if (
        input?.status &&
        ["open", "in_progress", "resolved", "closed"].includes(input.status)
      ) {
        conditions.push(
          eq(
            supportTicket.status,
            input.status as "open" | "in_progress" | "resolved" | "closed",
          ),
        );
      }

      const tickets = await db
        .select()
        .from(supportTicket)
        .where(and(...conditions))
        .orderBy(desc(supportTicket.createdAt))
        .limit(limit)
        .offset(offset);

      const [countResult] = await db
        .select({ count: sql<number>`count(*)` })
        .from(supportTicket)
        .where(and(...conditions));

      const totalCount = Number(countResult?.count) || 0;

      return {
        tickets,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages: Math.ceil(totalCount / limit),
        },
      };
    }),

  /** Get single ticket with replies */
  getTicketDetails: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/tickets/{ticketId}",
      tags: ["Customer"],
      summary: "Get ticket details with replies",
    })
    .input(z.object({ ticketId: z.number() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      const [ticket] = await db
        .select()
        .from(supportTicket)
        .where(eq(supportTicket.id, input.ticketId));

      if (!ticket) {
        throw new ORPCError("NOT_FOUND", { message: "Ticket not found" });
      }

      if (ticket.customerId !== userId) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }

      const replies = await db
        .select({
          id: supportTicketReply.id,
          ticketId: supportTicketReply.ticketId,
          userId: supportTicketReply.userId,
          message: supportTicketReply.message,
          isStaffReply: supportTicketReply.isStaffReply,
          createdAt: supportTicketReply.createdAt,
          userName: user.name,
          userImage: user.image,
        })
        .from(supportTicketReply)
        .leftJoin(user, eq(supportTicketReply.userId, user.id))
        .where(eq(supportTicketReply.ticketId, input.ticketId))
        .orderBy(supportTicketReply.createdAt);

      return {
        ticket: {
          ...ticket,
          replies: replies.map((r) => ({
            ...r,
            user: {
              id: r.userId,
              name: r.userName || "Unknown",
              image: r.userImage,
            },
          })),
        },
      };
    }),

  // ── Item Requests ────────────────────────────────────────────

  /** Get customer's item requests */
  getCustomerItemRequests: protectedProcedure
    .route({
      method: "GET",
      path: "/customer/item-requests",
      tags: ["Customer"],
      summary: "Get customer item requests",
    })
    .input(
      z
        .object({
          page: z.number().min(1).default(1),
          limit: z.number().min(1).max(50).default(10),
          status: z.string().optional(),
          search: z.string().optional(),
        })
        .optional(),
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const page = input?.page ?? 1;
      const limit = input?.limit ?? 10;
      const offset = (page - 1) * limit;

      const conditions: ReturnType<typeof eq>[] = [
        eq(itemRequest.customerId, userId),
      ];

      if (input?.status && input.status !== "all") {
        conditions.push(eq(itemRequest.status, input.status as never));
      }

      if (input?.search) {
        conditions.push(
          sql`(${ilike(itemRequest.itemName, `%${input.search}%`)} OR ${ilike(
            itemRequest.requestNumber,
            `%${input.search}%`,
          )})`,
        );
      }

      const [countResult] = await db
        .select({ count: count() })
        .from(itemRequest)
        .where(and(...conditions));

      const totalCount = countResult?.count || 0;

      const requests = await db
        .select({
          id: itemRequest.id,
          requestNumber: itemRequest.requestNumber,
          customerId: itemRequest.customerId,
          itemName: itemRequest.itemName,
          brand: itemRequest.brand,
          category: itemRequest.category,
          quantity: itemRequest.quantity,
          description: itemRequest.description,
          image: itemRequest.image,
          status: itemRequest.status,
          adminResponse: itemRequest.adminResponse,
          suggestedProductId: itemRequest.suggestedProductId,
          processedById: itemRequest.processedById,
          processedAt: itemRequest.processedAt,
          createdAt: itemRequest.createdAt,
          updatedAt: itemRequest.updatedAt,
          suggestedProduct: {
            id: product.id,
            name: product.name,
            price: product.price,
            image: product.image,
          },
        })
        .from(itemRequest)
        .leftJoin(product, eq(itemRequest.suggestedProductId, product.id))
        .where(and(...conditions))
        .orderBy(desc(itemRequest.createdAt))
        .limit(limit)
        .offset(offset);

      return {
        requests,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages: Math.ceil(totalCount / limit),
        },
      };
    }),

  // ── Brand Updates ───────────────────────────────────────────

  /** Get active brand updates */
  getBrandUpdates: publicProcedure
    .route({
      method: "GET",
      path: "/customer/brand-updates",
      tags: ["Customer"],
      summary: "Get active brand updates",
    })
    .handler(async () => {
      const updates = await db
        .select()
        .from(brandUpdate)
        .where(eq(brandUpdate.active, true))
        .orderBy(desc(brandUpdate.createdAt));
      return { updates };
    }),

  // ── Offers ──────────────────────────────────────────────────

  /** Get active offers for homepage display */
  getActiveOffers: publicProcedure
    .route({
      method: "GET",
      path: "/customer/offers",
      tags: ["Customer"],
      summary: "Get active offers",
      description: "Get all active offers to display on the homepage",
    })
    .input(
      z
        .object({
          limit: z.number().min(1).max(50).default(10),
        })
        .optional(),
    )
    .handler(async ({ input }) => {
      const limit = input?.limit || 10;
      const activeOffers = await db
        .select()
        .from(offer)
        .where(eq(offer.active, true))
        .orderBy(desc(offer.priority), desc(offer.createdAt))
        .limit(limit);
      return { offers: activeOffers };
    }),

  /** Get single active offer details */
  getOfferById: publicProcedure
    .route({
      method: "GET",
      path: "/customer/offers/{id}",
      tags: ["Customer"],
      summary: "Get offer by id",
      description: "Get a single active offer details by id",
    })
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input }) => {
      const foundOffer = await db.query.offer.findFirst({
        where: and(eq(offer.id, input.id), eq(offer.active, true)),
      });

      if (!foundOffer) {
        throw new ORPCError("NOT_FOUND", { message: "Offer not found" });
      }

      return { offer: foundOffer };
    }),

  /** Get combo offers by category */
  getComboOffers: publicProcedure
    .route({
      method: "GET",
      path: "/customer/combo-offers",
      tags: ["Customer"],
      summary: "Get combo offers",
      description: "Get all active combo offers filtered by category",
    })
    .input(
      z
        .object({
          category: z.string().optional(),
          limit: z.number().min(1).max(50).default(12),
        })
        .optional(),
    )
    .handler(async ({ input }) => {
      const limit = input?.limit || 12;
      const conditions = [eq(comboOffer.active, true)];

      if (input?.category) {
        conditions.push(eq(comboOffer.category, input.category));
      }

      const offers = await db
        .select()
        .from(comboOffer)
        .where(and(...conditions))
        .orderBy(desc(comboOffer.priority), desc(comboOffer.createdAt))
        .limit(limit);

      return { offers };
    }),

  // ── Verified Users ──────────────────────────────────────────

  /** Get verified users with filtering & pagination */
  getVerifiedUsers: publicProcedure
    .route({
      method: "GET",
      path: "/customer/verified-users",
      tags: ["Customer"],
      summary: "Get verified users",
    })
    .input(
      z.object({
        search: z.string().optional(),
        area: z.string().optional(),
        sortBy: z.enum(["top_buyers", "most_orders", "newest"]).optional(),
        page: z.number().optional(),
        limit: z.number().optional(),
      }),
    )
    .handler(async ({ input }) => {
      const page = input.page || 1;
      const limit = input.limit || 12;
      const offset = (page - 1) * limit;

      // Build where conditions
      const conditions = [eq(user.role, "customer"), eq(user.banned, false)];

      if (input.search) {
        const searchTerm = `%${input.search.toLowerCase()}%`;
        conditions.push(
          sql`(
            LOWER(${user.name}) ILIKE ${searchTerm} OR
            LOWER(COALESCE(${user.shopName}, '')) ILIKE ${searchTerm} OR
            LOWER(COALESCE(${user.ownerName}, '')) ILIKE ${searchTerm}
          )`,
        );
      }

      const baseUsers = await db
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          shopName: user.shopName,
          ownerName: user.ownerName,
          image: user.image,
          createdAt: user.createdAt,
        })
        .from(user)
        .where(and(...conditions));

      // Enrich each user with order stats and reviews
      const usersWithDetails = await Promise.all(
        baseUsers.map(async (u) => {
          const orderStats = await db
            .select({
              orderCount: count(order.id),
              totalSpend: sum(order.total),
              area: sql<string>`MODE() WITHIN GROUP (ORDER BY ${order.shippingArea})`,
            })
            .from(order)
            .where(eq(order.userId, u.id))
            .groupBy(order.userId);

          const userReviews = await db
            .select({
              id: productReview.id,
              comment: productReview.comment,
              rating: productReview.rating,
            })
            .from(productReview)
            .where(eq(productReview.userId, u.id))
            .orderBy(desc(productReview.createdAt))
            .limit(2);

          const stats = orderStats[0];
          return {
            ...u,
            area: stats?.area || null,
            totalOrders: Number(stats?.orderCount) || 0,
            totalSpend: Number(stats?.totalSpend) || 0,
            reviews: userReviews,
          };
        }),
      );

      // Filter by area
      let filteredUsers = usersWithDetails;
      if (input.area && input.area !== "all") {
        filteredUsers = usersWithDetails.filter((u) =>
          u.area?.toLowerCase().includes(input.area!.toLowerCase()),
        );
      }

      // Sort
      const sortedUsers = [...filteredUsers].sort((a, b) => {
        switch (input.sortBy) {
          case "most_orders":
            return b.totalOrders - a.totalOrders;
          case "newest":
            return (
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          case "top_buyers":
          default:
            return b.totalOrders - a.totalOrders;
        }
      });

      // Paginate
      const paginatedUsers = sortedUsers.slice(offset, offset + limit);

      // Unique areas for filters
      const uniqueAreas = [
        ...new Set(
          usersWithDetails.map((u) => u.area).filter((a): a is string => !!a),
        ),
      ].sort();

      return {
        users: paginatedUsers,
        totalCount: sortedUsers.length,
        totalPages: Math.ceil(sortedUsers.length / limit),
        currentPage: page,
        areas: uniqueAreas,
      };
    }),

  /** Get count of verified users */
  getVerifiedUsersCount: publicProcedure
    .route({
      method: "GET",
      path: "/customer/verified-users/count",
      tags: ["Customer"],
      summary: "Get verified users count",
    })
    .handler(async () => {
      const [result] = await db
        .select({ count: count() })
        .from(user)
        .where(and(eq(user.role, "customer"), eq(user.banned, false)));
      return { count: Number(result?.count) || 0 };
    }),

  /** Get products purchased by a customer (public, for verified-customers page) */
  getCustomerPurchasedProducts: publicProcedure
    .route({
      method: "GET",
      path: "/customer/{customerId}/purchased-products",
      tags: ["Customer"],
      summary: "Get customer purchased products (public)",
      description:
        "Get aggregated list of products a customer has ordered (public access)",
    })
    .input(z.object({ customerId: z.string().min(1) }))
    .handler(async ({ input }) => {
      const products = await db
        .select({
          productId: orderItem.productId,
          productName: orderItem.productName,
          productImage: orderItem.productImage,
          productSize: orderItem.productSize,
          totalQuantity: sql<number>`SUM(${orderItem.quantity})::int`,
          totalOrders: sql<number>`COUNT(DISTINCT ${orderItem.orderId})::int`,
          lastOrderedAt: sql<Date>`MAX(${order.createdAt})`,
          categoryId: product.categoryId,
        })
        .from(orderItem)
        .innerJoin(order, eq(orderItem.orderId, order.id))
        .innerJoin(product, eq(orderItem.productId, product.id))
        .where(eq(order.userId, input.customerId))
        .groupBy(
          orderItem.productId,
          orderItem.productName,
          orderItem.productImage,
          orderItem.productSize,
          product.categoryId,
        )
        .orderBy(desc(sql`MAX(${order.createdAt})`))
        .limit(20);

      const categoryIds = [
        ...new Set(products.map((p) => p.categoryId).filter(Boolean)),
      ] as number[];

      let categoryMap: Record<number, string> = {};
      if (categoryIds.length > 0) {
        const categories = await db
          .select({ id: category.id, name: category.name })
          .from(category)
          .where(inArray(category.id, categoryIds));

        categoryMap = Object.fromEntries(categories.map((c) => [c.id, c.name]));
      }

      return {
        data: products.map((p) => ({
          productId: p.productId,
          productName: p.productName,
          productImage: p.productImage,
          productSize: p.productSize,
          categoryName: p.categoryId ? categoryMap[p.categoryId] || null : null,
          totalQuantity: Number(p.totalQuantity) || 0,
          totalOrders: Number(p.totalOrders) || 0,
          lastOrderedAt: p.lastOrderedAt,
        })),
      };
    }),

  // ── Shops (Seller Store Discovery) ─────────────────────────

  /** List approved shops for consumer browsing */
  getShops: publicProcedure
    .route({
      method: "GET",
      path: "/customer/shops",
      tags: ["Customer"],
      summary: "List approved seller shops",
    })
    .input(
      z.object({
        /** A place or a shop's name. */
        location: z.string().trim().max(100).optional(),
        /** Category slug: only shops that sell something in it. */
        category: z.string().trim().max(150).optional(),
        /** The buyer's place: nearest shops first, none left out. */
        lat: z.string().optional(),
        lng: z.string().optional(),
        page: z.number().default(1),
        limit: z.number().default(12),
      }),
    )
    .handler(async ({ input }) => {
      const page = input.page;
      const limit = input.limit;
      const offset = (page - 1) * limit;

      const conditions: SQL[] = [
        eq(user.role, "shop_owner"),
        eq(user.sellerStatus, "approved"),
        sql`${user.shopSlug} IS NOT NULL`,
      ];

      if (input.location) {
        const matches = shopTextMatches(input.location);
        if (matches) conditions.push(matches);
      }
      if (input.category) conditions.push(shopSellsCategory(input.category));

      const latitude = Number.parseFloat(input.lat ?? "");
      const longitude = Number.parseFloat(input.lng ?? "");
      const nearestFirst =
        Number.isFinite(latitude) && Number.isFinite(longitude)
          ? [sql`${shopDistanceKm(latitude, longitude)} asc nulls last`]
          : [];

      const where = and(...conditions);

      const [shops, countResult] = await Promise.all([
        db
          .select({
            id: user.id,
            name: user.name,
            shopName: user.shopName,
            shopSlug: user.shopSlug,
            shopAddress: user.shopAddress,
            businessType: user.businessType,
            image: user.image,
            shopLogo: user.shopLogo,
          })
          .from(user)
          .where(where)
          .orderBy(...nearestFirst, asc(user.shopName), asc(user.id))
          .limit(limit)
          .offset(offset),
        db.select({ count: count() }).from(user).where(where),
      ]);

      const totalCount = countResult[0]?.count || 0;
      const profiles = shops.length
        ? (
            await db.execute<ShopCardProfile>(
              shopCardProfilesQuery(shops.map((shop) => shop.id)),
            )
          ).rows
        : [];
      const profilesByShop = new Map(
        profiles.map((profile) => [profile.userId, profile]),
      );

      return {
        shops: shops.map((shop) => ({
          ...shop,
          cardProfile: profilesByShop.get(shop.id) ?? null,
        })),
        pagination: {
          page,
          limit,
          totalCount,
          totalPages: Math.ceil(totalCount / limit),
        },
      };
    }),

  /** Get public identity and business contacts shared by the storefront shell. */
  getShopNavigation: publicProcedure
    .route({
      method: "GET",
      path: "/customer/shops/{slug}/navigation",
      tags: ["Customer"],
      summary: "Get storefront identity and available brands",
    })
    .input(z.object({ slug: z.string().trim().min(1).max(200) }))
    .handler(async ({ input }) => {
      const shop = await db
        .select({
          id: user.id,
          name: user.name,
          shopName: user.shopName,
          shopSlug: user.shopSlug,
          image: user.image,
          shopLogo: user.shopLogo,
          phoneNumber: user.phoneNumber,
          shopOpeningTime: user.shopOpeningTime,
          shopClosingTime: user.shopClosingTime,
        })
        .from(user)
        .where(
          and(
            eq(user.shopSlug, input.slug),
            eq(user.role, "shop_owner"),
            eq(user.sellerStatus, "approved"),
          ),
        )
        .limit(1);

      if (!shop[0]) {
        throw new ORPCError("NOT_FOUND", { message: "Shop not found" });
      }

      // Publish only business contact channels, never the full application or login email.
      const contacts = await db.query.sellerApplication.findFirst({
        where: and(
          eq(sellerApplication.userId, shop[0].id),
          eq(sellerApplication.status, "approved"),
        ),
        orderBy: [desc(sellerApplication.createdAt)],
        columns: {
          phoneNumber: true,
          email: true,
          facebookUrl: true,
          instagramUrl: true,
          tiktokUrl: true,
          twitterUrl: true,
        },
      });

      // This inventory projection intentionally has no catalog search or pagination.
      const brandStock = await db.query.inventory.findMany({
        where: and(
          eq(inventory.ownerType, "shop"),
          eq(inventory.ownerId, shop[0].id),
        ),
        columns: { retailPrice: true },
        with: {
          variant: {
            columns: { isActive: true },
            with: {
              product: {
                columns: {
                  status: true,
                  visibility: true,
                  creatorSource: true,
                  createdById: true,
                  scheduledAt: true,
                },
                with: {
                  brand: { columns: { id: true, name: true, slug: true, logo: true } },
                },
              },
            },
          },
        },
      });

      return {
        availableBrands: collectAvailableRetailerBrands(
          brandStock, shop[0].id, new Date(),
        ),
        shop: {
          ...shop[0],
          phoneNumber: contacts?.phoneNumber || shop[0].phoneNumber,
          businessEmail: contacts?.email && !isPhoneAuthEmail(contacts.email)
            ? contacts.email
            : null,
          facebookUrl: contacts?.facebookUrl ?? null,
          instagramUrl: contacts?.instagramUrl ?? null,
          tiktokUrl: contacts?.tiktokUrl ?? null,
          twitterUrl: contacts?.twitterUrl ?? null,
        },
      };
    }),

  /** Get a single shop by slug with their retail products */
  getShopBySlug: publicProcedure
    .route({
      method: "GET",
      path: "/customer/shops/{slug}",
      tags: ["Customer"],
      summary: "Get shop details and retail products",
    })
    .input(
      z.object({
        slug: z.string(),
        productSlug: z.string().trim().max(200).optional().nullable(),
        search: z.string().trim().max(150).optional().nullable(),
        category: z.string().trim().max(150).optional().nullable(),
        subcategory: z.string().trim().max(150).optional().nullable(),
        sort: z.enum(retailerStorefrontSortValues).default("recommended"),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(48).default(12),
      }),
    )
    .handler(async ({ context, input }) => {
      // 1. Find the shop owner by slug
      const shop = await db
        .select({
          id: user.id,
          name: user.name,
          shopName: user.shopName,
          shopSlug: user.shopSlug,
          shopAddress: user.shopAddress,
          businessType: user.businessType,
          image: user.image,
          shopLogo: user.shopLogo,
          shopOpeningTime: user.shopOpeningTime,
          shopClosingTime: user.shopClosingTime,
          phoneNumber: user.phoneNumber,
          shopLat: user.shopLat,
          shopLng: user.shopLng,
        })
        .from(user)
        .where(
          and(
            eq(user.shopSlug, input.slug),
            eq(user.role, "shop_owner"),
            eq(user.sellerStatus, "approved"),
          ),
        )
        .limit(1);

      if (!shop[0]) {
        throw new ORPCError("NOT_FOUND", { message: "Shop not found" });
      }

      const shopData = shop[0];

      const [codes, followerCountResult, viewerFollow] = await Promise.all([
        sellerCodes([shopData.id]),
        db
          .select({ count: count() })
          .from(shopFollower)
          .where(eq(shopFollower.shopId, shopData.id)),
        context.session?.user.role === "consumer"
          ? db.query.shopFollower.findFirst({
              where: and(
                eq(shopFollower.shopId, shopData.id),
                eq(shopFollower.consumerId, context.session.user.id),
              ),
              columns: { consumerId: true },
            })
          : Promise.resolve(undefined),
      ]);

      // 2. Get shop's retail inventory with product details
      const inventoryItems = await db.query.inventory.findMany({
        where: and(
          eq(inventory.ownerType, "shop"),
          eq(inventory.ownerId, shopData.id),
        ),
        with: {
          variant: {
            columns: {
              id: true,
              sku: true,
              unitLabel: true,
              quantitySelectorLabel: true,
              price: true,
              isActive: true,
              sortOrder: true,
              exchangeEnabled: true,
              exchangeCreditAmount: true,
            },
            with: {
              product: {
                columns: {
                  id: true,
                  name: true,
                  slug: true,
                  image: true,
                  description: true,
                  status: true,
                  visibility: true,
                  scheduledAt: true,
                  creatorSource: true,
                  createdById: true,
                  createdAt: true,
                },
                with: {
                  images: true,
                  category: { columns: { name: true, slug: true } },
                  subCategory: { columns: { name: true, slug: true } },
                },
              },
            },
          },
        },
      });

      // 3. Transform into product-centric view with shop prices
      const productMap = new Map<number, any>();
      const availabilityTime = new Date();
      for (const inv of inventoryItems) {
        const prod = inv.variant?.product;
        if (!prod || !isAvailableRetailerStock(inv, shopData.id, availabilityTime)) {
          continue;
        }

        if (!productMap.has(prod.id)) {
          productMap.set(prod.id, {
            ...prod,
            variants: [],
          });
        }

        productMap.get(prod.id)!.variants.push({
          variantId: inv.variantId,
          sku: inv.variant?.sku,
          unitLabel: inv.variant?.unitLabel,
          quantitySelectorLabel: inv.variant?.quantitySelectorLabel,
          basePrice: inv.variant?.price,
          retailPrice: inv.retailPrice,
          availableQty: inv.availableQty,
          sortOrder: inv.variant?.sortOrder ?? 0,
          exchangeEnabled: Boolean(inv.variant?.exchangeEnabled),
          exchangeCreditAmount: inv.variant?.exchangeCreditAmount ?? "0",
          canExchange: Boolean(inv.variant?.exchangeEnabled),
        });
      }

      let completeCatalog = Array.from(productMap.values()).map((product) => {
        const variants = (
          product.variants as Array<{
            retailPrice: string | number;
            availableQty: string | number;
            sortOrder?: number | null;
          }>
        ).sort((left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0));

        return {
          ...product,
          variants,
          lowestRetailPrice: Math.min(
            ...variants.map((variant) => Number(variant.retailPrice)),
          ),
          variantCount: variants.length,
          totalAvailableQty: variants.reduce(
            (sum, variant) => sum + Number(variant.availableQty),
            0,
          ),
        };
      });
      const allProductIds = completeCatalog.map((product) =>
        Number(product.id),
      );
      const [soldOrderCountMap, storeOrderStats, storeReviewStats] =
        await Promise.all([
          getShopProductSoldOrderCountMap(shopData.id, allProductIds),
          db
            .select({
              totalCustomers: sql<number>`COUNT(DISTINCT ${order.userId})::int`,
              totalOrders: sql<number>`COUNT(*)::int`,
            })
            .from(order)
            .where(
              and(
                eq(order.shopId, shopData.id),
                eq(order.orderType, "b2c"),
                ne(order.status, "cancelled"),
              ),
            ),
          allProductIds.length > 0
            ? db
                .select({
                  averageRating: avg(productReview.rating),
                  totalReviews: count(productReview.id),
                })
                .from(productReview)
                .where(inArray(productReview.productId, allProductIds))
            : Promise.resolve([]),
        ]);

      completeCatalog = completeCatalog.map((catalogProduct) => ({
        ...catalogProduct,
        soldOrderCount: soldOrderCountMap[catalogProduct.id] ?? 0,
      }));
      const facets = buildRetailerStorefrontFacets(completeCatalog);
      const filteredProducts = filterAndSortRetailerStorefrontProducts(
        completeCatalog,
        {
          productSlug: input.productSlug,
          search: input.search,
          category: input.category,
          subcategory: input.subcategory,
          sort: input.sort,
        },
      );
      const totalCount = filteredProducts.length;
      const totalPages = Math.ceil(totalCount / input.limit);
      const safePage = totalPages > 0 ? Math.min(input.page, totalPages) : 1;
      const offset = (safePage - 1) * input.limit;
      const pageProducts = filteredProducts.slice(offset, offset + input.limit);
      const pageProductIds = pageProducts.map((product) => Number(product.id));
      const reviewStatsMap = await getReferenceReviewStatsMap(pageProductIds);

      // Each variant's best offer for the store cards (client 2026-12-20,
      // item 16); the card shows its cheapest variant's. Offers no card can
      // show come back as lines.
      const { prices: offerPrices, notes: offerNotes } = await getStoreOffers({
        ownerId: shopData.id,
        ownerKind: "shop",
        items: pageProducts.flatMap((product) =>
          (
            product.variants as Array<{
              variantId: number;
              retailPrice: string | number;
            }>
          ).map((variant) => ({
            variantId: variant.variantId,
            productId: Number(product.id),
            unitPrice: Number(variant.retailPrice),
          })),
        ),
      });

      return {
        shop: {
          ...shopData,
          /** What a buyer types at checkout to order from this shop. */
          sellerId: codes.get(shopData.id) ?? shopData.shopSlug,
        },
        products: pageProducts.map((product) => {
          const reviewStats = reviewStatsMap[product.id];
          const variants = (
            product.variants as Array<{
              variantId: number;
              retailPrice: string | number;
            }>
          ).map((variant) => ({
            ...variant,
            offer: offerPrices.get(variant.variantId) ?? null,
          }));
          const cheapest = [...variants].sort(
            (left, right) => Number(left.retailPrice) - Number(right.retailPrice),
          )[0];
          return {
            ...product,
            variants,
            offer:
              cheapest?.offer ??
              variants.find((variant) => variant.offer)?.offer ??
              null,
            averageRating: reviewStats?.averageRating ?? 0,
            totalReviews: reviewStats?.totalReviews ?? 0,
            soldOrderCount: soldOrderCountMap[product.id] ?? 0,
          };
        }),
        facets,
        offerNotes,
        catalogProductCount: completeCatalog.length,
        followState: {
          followerCount: followerCountResult[0]?.count ?? 0,
          isFollowing: Boolean(viewerFollow),
        },
        storeStats: {
          averageRating: storeReviewStats[0]?.averageRating
            ? Number.parseFloat(storeReviewStats[0].averageRating)
            : 0,
          totalReviews: storeReviewStats[0]?.totalReviews ?? 0,
          totalOrders: storeOrderStats[0]?.totalOrders ?? 0,
          totalCustomers: storeOrderStats[0]?.totalCustomers ?? 0,
        },
        pagination: {
          page: safePage,
          limit: input.limit,
          totalCount,
          totalPages,
        },
      };
    }),

  /** Get one retailer-owned product with exact store inventory and prices. */
  getStoreProductDetail: publicProcedure
    .route({
      method: "GET",
      path: "/customer/shops/{shopSlug}/products/{productSlug}",
      tags: ["Customer"],
      summary: "Get a retailer-owned product detail",
    })
    .input(
      z.object({
        shopSlug: z.string().trim().min(1),
        productSlug: z.string().trim().min(1),
      }),
    )
    .handler(async ({ input }) => {
      const shop = await db.query.user.findFirst({
        where: and(
          eq(user.shopSlug, input.shopSlug),
          eq(user.role, "shop_owner"),
          eq(user.sellerStatus, "approved"),
        ),
        columns: {
          id: true,
          name: true,
          shopName: true,
          shopSlug: true,
          shopAddress: true,
          businessType: true,
          image: true,
          shopLat: true,
          shopLng: true,
          phoneNumber: true,
        },
      });

      if (!shop) {
        throw new ORPCError("NOT_FOUND", { message: "Shop not found" });
      }

      const foundProduct = await db.query.product.findFirst({
        where: and(
          eq(product.slug, input.productSlug),
          eq(product.creatorSource, "shop"),
          eq(product.createdById, shop.id),
          ...getWebViewProductConditions(),
        ),
        with: {
          category: {
            columns: { name: true, slug: true },
            with: {
              type: { columns: { family: true, name: true, slug: true } },
            },
          },
          subCategory: { columns: { name: true, slug: true } },
          brand: { columns: { id: true, name: true, slug: true } },
          images: { columns: { imageUrl: true } },
          ...PRODUCT_CODE_RELATIONS,
        },
      });

      if (!foundProduct) {
        throw new ORPCError("NOT_FOUND", {
          message: "Store product not found",
        });
      }

      const variantRows = await db.query.productVariant.findMany({
        where: eq(productVariant.productId, foundProduct.id),
        with: { sourceVariantOption: true },
        orderBy: [asc(productVariant.sortOrder), asc(productVariant.id)],
      });
      const variantIds = variantRows.map((variant) => variant.id);
      const inventoryRows =
        variantIds.length > 0
          ? await db.query.inventory.findMany({
              where: and(
                eq(inventory.ownerType, "shop"),
                eq(inventory.ownerId, shop.id),
                inArray(inventory.variantId, variantIds),
              ),
              columns: {
                variantId: true,
                availableQty: true,
                retailPrice: true,
              },
            })
          : [];
      const inventoryByVariantId = new Map(
        inventoryRows.map((row) => [row.variantId, row]),
      );

      const {
        coreProduct: _coreProduct,
        variantPrices: _variantPrices,
        ...storeProduct
      } = foundProduct;
      const detail = buildStoreProductDetail({
        shop,
        product: storeProduct,
        variants: variantRows.map((variant) => {
          const inventoryRow = inventoryByVariantId.get(variant.id);
          const { sourceVariantOption: _sourceVariantOption, ...variantData } =
            variant;
          return {
            ...variantData,
            productCodes: saleModeProductCodes({
              product: foundProduct,
              variant,
            }),
            inventory:
              inventoryRow?.retailPrice != null
                ? {
                    availableQty: inventoryRow.availableQty,
                    retailPrice: inventoryRow.retailPrice,
                  }
                : null,
          };
        }),
      });

      if (!detail) {
        throw new ORPCError("NOT_FOUND", {
          message: "Store product has no purchasable variants",
        });
      }

      const [reviewStatsMap, soldOrderCountMap, offerPrices] =
        await Promise.all([
          getReferenceReviewStatsMap([foundProduct.id]),
          getShopProductSoldOrderCountMap(shop.id, [foundProduct.id]),
          // Each variant's best offer (client 2026-12-20, item 16).
          getStoreOfferPrices({
            ownerId: shop.id,
            ownerKind: "shop",
            items: variantRows.flatMap((variant) => {
              const price = inventoryByVariantId.get(variant.id)?.retailPrice;
              return price == null
                ? []
                : [
                    {
                      variantId: variant.id,
                      productId: foundProduct.id,
                      unitPrice: Number(price),
                    },
                  ];
            }),
          }),
        ]);

      return {
        ...detail,
        variantOffers: Object.fromEntries(offerPrices),
        reviewStats: reviewStatsMap[foundProduct.id] ?? {
          averageRating: 0,
          totalReviews: 0,
        },
        soldOrderCount: soldOrderCountMap[foundProduct.id] ?? 0,
      };
    }),

  /** Get all sellers who have a specific product in stock */
  getProductSellers: publicProcedure
    .route({
      method: "GET",
      path: "/customer/products/{productId}/sellers",
      tags: ["Customer"],
      summary: "Get sellers selling a product with their prices",
    })
    .input(z.object({ productId: z.number() }))
    .handler(async ({ input }) => {
      // 1. Get all active variant IDs for this product
      // We check all variant types because the conversion may store
      // inventory against the TRADE variant when linkedRetailVariantId is null
      const activeVariants = await db
        .select({ id: productVariant.id })
        .from(productVariant)
        .where(
          and(
            eq(productVariant.productId, input.productId),
            eq(productVariant.isActive, true),
          ),
        );

      const variantIds = activeVariants.map((v) => v.id);
      if (variantIds.length === 0) {
        return { sellers: [] };
      }

      // 2. Find all shop inventories for these variants with stock > 0
      const shopInventories = await db
        .select({
          shopId: inventory.ownerId,
          variantId: inventory.variantId,
          retailPrice: inventory.retailPrice,
          availableQty: inventory.availableQty,
        })
        .from(inventory)
        .where(
          and(
            eq(inventory.ownerType, "shop"),
            inArray(inventory.variantId, variantIds),
            sql`CAST(${inventory.availableQty} AS numeric) > 0`,
          ),
        );

      if (shopInventories.length === 0) {
        return { sellers: [] };
      }

      // 3. Get unique shop IDs and fetch shop details
      const shopIds = [...new Set(shopInventories.map((inv) => inv.shopId))];
      const shops = await db
        .select({
          id: user.id,
          name: user.name,
          shopName: user.shopName,
          shopSlug: user.shopSlug,
          shopAddress: user.shopAddress,
          image: user.image,
        })
        .from(user)
        .where(
          and(
            inArray(user.id, shopIds),
            eq(user.role, "shop_owner"),
            eq(user.sellerStatus, "approved"),
          ),
        );

      const shopMap = new Map(shops.map((s) => [s.id, s]));

      // 4. Group inventories by shop, picking the lowest price variant per shop
      const sellerMap = new Map<
        string,
        {
          shopId: string;
          shopName: string | null;
          shopSlug: string | null;
          shopImage: string | null;
          shopAddress: string | null;
          retailPrice: string | null;
          availableQty: string;
        }
      >();

      for (const inv of shopInventories) {
        const shop = shopMap.get(inv.shopId);
        if (!shop) continue; // Not approved or not found

        const existing = sellerMap.get(inv.shopId);
        const currentPrice = Number(inv.retailPrice || 0);
        const existingPrice = Number(existing?.retailPrice || Infinity);

        if (!existing || currentPrice < existingPrice) {
          sellerMap.set(inv.shopId, {
            shopId: shop.id,
            shopName: shop.shopName || shop.name,
            shopSlug: shop.shopSlug,
            shopImage: shop.image,
            shopAddress: shop.shopAddress,
            retailPrice: inv.retailPrice,
            availableQty: inv.availableQty,
          });
        }
      }

      // Sort by price ascending
      const sellers = Array.from(sellerMap.values()).sort(
        (a, b) => Number(a.retailPrice || 0) - Number(b.retailPrice || 0),
      );

      return { sellers };
    }),

  /** List available areas for the area picker */
  getAreas: publicProcedure
    .route({
      method: "GET",
      path: "/customer/areas",
      tags: ["Customer"],
      summary: "List available service areas",
    })
    .handler(async () => {
      const areas = await db.query.area.findMany({
        where: eq(area.isActive, true),
        orderBy: [asc(area.name)],
        columns: {
          id: true,
          name: true,
          slug: true,
          parentId: true,
        },
      });
      return { areas };
    }),

  /** Find areas containing a given lat/lng point */
  getNearbyAreas: publicProcedure
    .route({
      method: "GET",
      path: "/customer/areas/nearby",
      tags: ["Customer"],
      summary: "Find areas containing a location",
    })
    .input(z.object({ lat: z.string(), lng: z.string() }))
    .handler(async ({ input }) => {
      const lat = parseFloat(input.lat);
      const lng = parseFloat(input.lng);
      if (isNaN(lat) || isNaN(lng)) return { areas: [] };
      const matches = await findAreasForPoint(lat, lng);
      return { areas: matches };
    }),

  /** Find sellers reachable from a given lat/lng */
  getNearbySellers: publicProcedure
    .route({
      method: "GET",
      path: "/customer/sellers/nearby",
      tags: ["Customer"],
      summary: "Find sellers serving a location",
    })
    .input(z.object({ lat: z.string(), lng: z.string() }))
    .handler(async ({ input }) => {
      const lat = parseFloat(input.lat);
      const lng = parseFloat(input.lng);
      if (isNaN(lat) || isNaN(lng)) return { sellers: [] };
      const sellers = await findSellersNearPoint(lat, lng);
      return { sellers };
    }),
};

// ════════════════════════════════════════════════════════════════
// MUTATIONS (customer-triggered actions)
// ════════════════════════════════════════════════════════════════

const mutations = {
  /** Follow or unfollow an approved retailer storefront. */
  setShopFollow: consumerProcedure
    .route({
      method: "POST",
      path: "/customer/shops/{shopId}/follow",
      tags: ["Customer"],
      summary: "Follow or unfollow a retailer storefront",
    })
    .input(
      z.object({
        shopId: z.string().trim().min(1),
        follow: z.boolean(),
      }),
    )
    .handler(async ({ context, input }) => {
      const consumerId = context.session.user.id;
      const shop = await db.query.user.findFirst({
        where: and(
          eq(user.id, input.shopId),
          eq(user.role, "shop_owner"),
          eq(user.sellerStatus, "approved"),
        ),
        columns: { id: true },
      });

      if (!shop) {
        throw new ORPCError("NOT_FOUND", { message: "Shop not found" });
      }

      if (input.follow) {
        await db
          .insert(shopFollower)
          .values({ consumerId, shopId: shop.id })
          .onConflictDoNothing();
      } else {
        await db
          .delete(shopFollower)
          .where(
            and(
              eq(shopFollower.consumerId, consumerId),
              eq(shopFollower.shopId, shop.id),
            ),
          );
      }

      const [followerCountResult] = await db
        .select({ count: count() })
        .from(shopFollower)
        .where(eq(shopFollower.shopId, shop.id));

      return {
        success: true,
        isFollowing: input.follow,
        followerCount: followerCountResult?.count ?? 0,
      };
    }),

  /** Save a product size, or update the quantity if it is already saved. */
  saveItem: consumerProcedure
    .route({
      method: "POST",
      path: "/customer/saved-items",
      tags: ["Customer"],
      summary: "Save an item",
    })
    .input(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(999).default(1),
        variantId: z.number().int().positive().optional(),
        shopId: z.string().min(1).optional(),
        cylinderSaleMode: z.enum(["new", "exchange"]).default("new"),
      }),
    )
    .handler(async ({ context, input }) => {
      const consumerId = context.session.user.id;
      await assertSavedItemSelection(input);

      const identity = {
        consumerId,
        productId: input.productId,
        variantId: input.variantId ?? null,
        shopId: input.shopId ?? null,
        cylinderSaleMode: input.cylinderSaleMode,
      };
      const existing = await db.query.savedItem.findFirst({
        where: savedItemIdentityWhere(identity),
        columns: { id: true },
      });

      if (existing) {
        await db
          .update(savedItem)
          .set({ quantity: input.quantity, updatedAt: new Date() })
          .where(eq(savedItem.id, existing.id));
        return { success: true, id: existing.id, saved: true };
      }

      const [created] = await db
        .insert(savedItem)
        .values({
          consumerId,
          productId: input.productId,
          variantId: identity.variantId,
          shopId: identity.shopId,
          quantity: input.quantity,
          cylinderSaleMode: input.cylinderSaleMode,
        })
        .returning({ id: savedItem.id });

      return { success: true, id: created?.id ?? null, saved: true };
    }),

  /** Change a saved item's quantity, size, or New / Exchange. */
  updateSavedItem: consumerProcedure
    .route({
      method: "POST",
      path: "/customer/saved-items/{id}",
      tags: ["Customer"],
      summary: "Update a saved item",
    })
    .input(
      z.object({
        id: z.number().int().positive(),
        quantity: z.number().int().min(1).max(999).optional(),
        variantId: z.number().int().positive().optional(),
        cylinderSaleMode: z.enum(["new", "exchange"]).optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const consumerId = context.session.user.id;
      const current = await db.query.savedItem.findFirst({
        where: and(
          eq(savedItem.id, input.id),
          eq(savedItem.consumerId, consumerId),
        ),
      });
      if (!current) {
        throw new ORPCError("NOT_FOUND", { message: "Saved item not found" });
      }

      const variantId = input.variantId ?? current.variantId;
      let cylinderSaleMode =
        input.cylinderSaleMode ?? current.cylinderSaleMode;
      const quantity = input.quantity ?? current.quantity;

      await assertSavedItemSelection({
        productId: current.productId,
        variantId: variantId ?? undefined,
        shopId: current.shopId ?? undefined,
      });

      if (cylinderSaleMode === "exchange") {
        const variant = variantId
          ? await db.query.productVariant.findFirst({
              where: eq(productVariant.id, variantId),
              columns: { exchangeEnabled: true },
            })
          : null;
        const snapshot =
          current.shopId && variantId
            ? await getRetailerCartInventorySnapshot({
                shopId: current.shopId,
                productId: current.productId,
                variantId,
              })
            : undefined;
        const exchangeEnabled = current.shopId
          ? retailerCylinderExchangeAvailable(snapshot)
          : Boolean(variant?.exchangeEnabled);
        if (!exchangeEnabled) cylinderSaleMode = "new";
      }

      const identity = {
        consumerId,
        productId: current.productId,
        variantId,
        shopId: current.shopId,
        cylinderSaleMode,
      };
      const duplicate = await db.query.savedItem.findFirst({
        where: savedItemIdentityWhere(identity),
        columns: { id: true, quantity: true },
      });

      if (duplicate && duplicate.id !== current.id) {
        const merged = Math.min(999, duplicate.quantity + quantity);
        await db
          .update(savedItem)
          .set({ quantity: merged, updatedAt: new Date() })
          .where(eq(savedItem.id, duplicate.id));
        await db.delete(savedItem).where(eq(savedItem.id, current.id));
        return { success: true, id: duplicate.id, quantity: merged };
      }

      const [updated] = await db
        .update(savedItem)
        .set({
          quantity,
          variantId,
          cylinderSaleMode,
          updatedAt: new Date(),
        })
        .where(eq(savedItem.id, current.id))
        .returning({ id: savedItem.id, quantity: savedItem.quantity });

      if (!updated) {
        throw new ORPCError("NOT_FOUND", { message: "Saved item not found" });
      }
      return { success: true, ...updated };
    }),

  /** Remove a saved item by id, or by the product size that was saved. */
  removeSavedItem: consumerProcedure
    .route({
      method: "POST",
      path: "/customer/saved-items/remove",
      tags: ["Customer"],
      summary: "Remove a saved item",
    })
    .input(
      z.object({
        id: z.number().int().positive().optional(),
        productId: z.number().int().positive().optional(),
        variantId: z.number().int().positive().optional(),
        shopId: z.string().min(1).optional(),
        cylinderSaleMode: z.enum(["new", "exchange"]).optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const consumerId = context.session.user.id;
      if (input.id) {
        const deleted = await db
          .delete(savedItem)
          .where(
            and(
              eq(savedItem.id, input.id),
              eq(savedItem.consumerId, consumerId),
            ),
          )
          .returning({ id: savedItem.id });
        if (deleted.length === 0) {
          throw new ORPCError("NOT_FOUND", { message: "Saved item not found" });
        }
        return { success: true };
      }

      if (!input.productId) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Choose a saved item to remove.",
        });
      }

      await db.delete(savedItem).where(
        savedItemIdentityWhere({
          consumerId,
          productId: input.productId,
          variantId: input.variantId ?? null,
          shopId: input.shopId ?? null,
          cylinderSaleMode: input.cylinderSaleMode ?? "new",
        }),
      );
      return { success: true };
    }),

  // ── Cart ─────────────────────────────────────────────────────

  /** Add item to cart */
  addToCart: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/cart/add",
      tags: ["Customer"],
      summary: "Add item to cart",
    })
    .input(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).default(1),
        variantId: z.number().int().positive().optional(),
        shopId: z.string().min(1).optional(),
        purchaseMode: z.enum(["open_order", "direct"]).optional(),
        cylinderSaleMode: z.enum(["new", "exchange"]).optional(),
        replaceCart: z.boolean().default(false),
      }),
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      const purchaseMode =
        input.purchaseMode ?? (input.shopId ? "direct" : "open_order");
      if (purchaseMode === "direct" && !input.shopId) {
        throw new ORPCError("BAD_REQUEST", {
          message: "A direct cart requires a retailer.",
        });
      }
      if (purchaseMode === "open_order" && input.shopId) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Open-order items cannot be tied to a retailer.",
        });
      }

      const productData = await db.query.product.findFirst({
        where: eq(product.id, input.productId),
        with: {
          category: {
            columns: { slug: true },
            with: {
              type: { columns: { family: true, name: true, slug: true } },
            },
          },
        },
      });
      if (!productData)
        throw new ORPCError("NOT_FOUND", { message: "Product not found" });
      const referenceVariant =
        purchaseMode === "open_order" && input.variantId
          ? await db.query.productVariant.findFirst({
              where: and(
                eq(productVariant.id, input.variantId),
                eq(productVariant.productId, input.productId),
              ),
              with: {
                catalogVariant: {
                  columns: {
                    brandId: true,
                    configurationState: true,
                    coreProductId: true,
                    isActive: true,
                  },
                },
              },
            })
          : null;
      if (purchaseMode === "open_order") {
        if (
          !referenceVariant ||
          !isOpenOrderReferenceSelectionEligible({
            product: productData,
            variant: referenceVariant,
          })
        ) {
          throw new ORPCError("BAD_REQUEST", {
            message:
              "Choose an active public catalog variant for an open order.",
          });
        }
      }

      let directVariantConfig: {
        id: number;
        exchangeEnabled: boolean;
        exchangeCreditAmount: string;
      } | null = null;
      if (purchaseMode === "direct") {
        if (
          productData.creatorSource !== "shop" ||
          productData.createdById !== input.shopId ||
          productData.status !== "active" ||
          productData.visibility !== "public" ||
          (productData.scheduledAt != null &&
            productData.scheduledAt > new Date())
        ) {
          throw new ORPCError("BAD_REQUEST", {
            message: "This product does not belong to the selected retailer.",
          });
        }

        if (!input.variantId) {
          throw new ORPCError("BAD_REQUEST", {
            message: "Choose a retailer variant before adding this item.",
          });
        }

        directVariantConfig =
          (await db.query.productVariant.findFirst({
            where: and(
              eq(productVariant.id, input.variantId),
              eq(productVariant.productId, input.productId),
              eq(productVariant.isActive, true),
            ),
            columns: {
              id: true,
              exchangeEnabled: true,
              exchangeCreditAmount: true,
            },
          })) ?? null;
        if (!directVariantConfig) {
          throw new ORPCError("BAD_REQUEST", {
            message: "The selected retailer variant is unavailable.",
          });
        }
      }

      const cylinderExchangeAvailable =
        purchaseMode === "direct"
          ? isWarehouseCylinderExchangeAvailable({
              isReturnablePack: productData.isReturnablePack,
              family: productData.category?.type?.family,
              name: productData.category?.type?.name,
              slug: productData.category?.type?.slug,
              exchangeEnabled: directVariantConfig?.exchangeEnabled,
            })
          : Boolean(referenceVariant?.exchangeEnabled);

      const cylinderSaleMode =
        input.cylinderSaleMode ??
        (cylinderExchangeAvailable ? "exchange" : "new");
      if (cylinderSaleMode === "exchange" && !cylinderExchangeAvailable) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Exchange is not enabled for this exact variant.",
        });
      }

      let itemPrice = productData.price;
      if (purchaseMode === "open_order" && input.variantId) {
        if (!referenceVariant) {
          throw new ORPCError("NOT_FOUND", {
            message: "Product option not found",
          });
        }
        const referencePricesByProduct =
          await getReferenceVariantPricesByProduct([referenceVariant]);
        try {
          itemPrice = resolveRetailerCylinderSale({
            newUnitPrice: getCanonicalReferenceVariantPrice(
              referenceVariant,
              referencePricesByProduct,
            ),
            exchangeEnabled: cylinderExchangeAvailable,
            exchangeCreditAmount: referenceVariant?.exchangeCreditAmount ?? "0",
            requestedMode: cylinderSaleMode,
            quantity: input.quantity,
          }).effectiveUnitPrice;
        } catch (error) {
          throw new ORPCError("BAD_REQUEST", {
            message:
              error instanceof Error
                ? error.message
                : "Reference cylinder pricing is invalid.",
          });
        }
      }

      return db.transaction(async (tx) => {
        // Serialize cart-source decisions for this customer. This closes the
        // race where simultaneous requests could add two different retailers
        // before either request observed the other's line.
        await lockCustomerCart(tx, userId);

        let userCart = await tx.query.cart.findFirst({
          where: eq(cart.userId, userId),
          with: {
            items: {
              columns: {
                id: true,
                productId: true,
                variantId: true,
                shopId: true,
                quantity: true,
              },
            },
          },
        });
        let existing: typeof cartItem.$inferSelect | undefined;
        if (userCart) {
          let replaceExistingItems = false;
          try {
            replaceExistingItems = resolveCartTransition({
              hasItems: userCart.items.length > 0,
              currentMode: userCart.mode,
              currentDirectShopId: userCart.directShopId,
              requestedMode: purchaseMode,
              requestedDirectShopId:
                purchaseMode === "direct" ? input.shopId! : null,
              replaceCart: input.replaceCart,
            }).replaceExistingItems;
          } catch (error) {
            throw new ORPCError("CONFLICT", {
              message:
                error instanceof Error
                  ? error.message
                  : "Replace the current cart first.",
            });
          }

          if (replaceExistingItems) {
            await tx.delete(cartItem).where(eq(cartItem.cartId, userCart.id));
          } else {
            const dupConditions = [
              eq(cartItem.cartId, userCart.id),
              eq(cartItem.productId, input.productId),
              input.variantId
                ? eq(cartItem.variantId, input.variantId)
                : isNull(cartItem.variantId),
              input.shopId
                ? eq(cartItem.shopId, input.shopId)
                : isNull(cartItem.shopId),
              eq(cartItem.cylinderSaleMode, cylinderSaleMode),
            ];
            existing = await tx.query.cartItem.findFirst({
              where: and(...dupConditions),
            });
          }

          await tx
            .update(cart)
            .set({
              mode: purchaseMode,
              directShopId: purchaseMode === "direct" ? input.shopId! : null,
            })
            .where(eq(cart.id, userCart.id));
        }

        if (purchaseMode === "direct" && input.shopId && input.variantId) {
          const retailerSnapshot = await getRetailerCartInventorySnapshot(
            {
              shopId: input.shopId,
              productId: input.productId,
              variantId: input.variantId,
            },
            tx,
          );
          const decision = requireSellableRetailerCartDecision(
            getRetailerCartDecision(retailerSnapshot, {
              shopId: input.shopId,
              productId: input.productId,
              variantId: input.variantId,
              requestedQuantity: input.quantity,
              existingQuantity: existing?.quantity ?? 0,
            }),
          );
          try {
            itemPrice = resolveRetailerCylinderSale({
              newUnitPrice: decision.retailPrice,
              exchangeEnabled: cylinderExchangeAvailable,
              exchangeCreditAmount:
                directVariantConfig?.exchangeCreditAmount ?? "0",
              requestedMode: cylinderSaleMode,
              quantity: (existing?.quantity ?? 0) + input.quantity,
            }).effectiveUnitPrice;
          } catch (error) {
            throw new ORPCError("BAD_REQUEST", {
              message:
                error instanceof Error
                  ? error.message
                  : "Cylinder sale configuration is invalid",
            });
          }
        }

        if (!userCart) {
          const [newCart] = await tx
            .insert(cart)
            .values({
              userId,
              mode: purchaseMode,
              directShopId: purchaseMode === "direct" ? input.shopId! : null,
            })
            .returning();
          userCart = { ...newCart!, items: [] };
        }

        if (existing) {
          await tx
            .update(cartItem)
            .set({
              quantity: existing.quantity + input.quantity,
              price: itemPrice,
              cylinderSaleMode,
            })
            .where(eq(cartItem.id, existing.id));
        } else {
          await tx.insert(cartItem).values({
            cartId: userCart.id,
            productId: input.productId,
            variantId: input.variantId ?? null,
            shopId: input.shopId ?? null,
            quantity: input.quantity,
            price: itemPrice,
            cylinderSaleMode,
          });
        }

        return {
          success: true,
          message:
            purchaseMode === "open_order"
              ? "Added to open order"
              : "Item added to cart",
          mode: purchaseMode,
        };
      });
    }),

  /**
   * Save the whole cart as the browser holds it, newest line first. The
   * browser is where a cart is edited (user 2026-12-23); this prices it and
   * keeps it for checkout and for the buyer's other devices.
   */
  syncCart: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/cart/sync",
      tags: ["Customer"],
      summary: "Save the whole cart",
    })
    .input(
      z.object({
        lines: z
          .array(
            z.object({
              productId: z.number().int().positive(),
              variantId: z.number().int().positive(),
              shopId: z.string().min(1).nullable(),
              quantity: z.number().int().min(1).max(1_000_000),
              cylinderSaleMode: z.enum(["new", "exchange"]),
            }),
          )
          .max(200),
      }),
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const source = resolveCustomerCartSource(
        input.lines.map((line) => line.shopId),
      );
      if (source.kind === "mixed") {
        throw new ORPCError("CONFLICT", {
          message:
            "Open-order items and direct retailer items cannot be mixed.",
        });
      }
      const { lines, notices } = await resolveCartLines(input.lines);
      const mode =
        lines.length === 0
          ? null
          : source.kind === "retailer"
            ? ("direct" as const)
            : ("open_order" as const);
      const directShopId =
        mode === "direct" && source.kind === "retailer" ? source.shopId : null;

      await db.transaction(async (tx) => {
        await lockCustomerCart(tx, userId);
        const existing = await tx.query.cart.findFirst({
          where: eq(cart.userId, userId),
          with: { items: { orderBy: NEWEST_CART_LINE_FIRST } },
        });
        // Rows keep their ids when nothing changed: a checkout quote is tied
        // to them.
        if (
          existing &&
          existing.mode === mode &&
          existing.directShopId === directShopId &&
          existing.items.length === lines.length &&
          existing.items.every((item, index) =>
            isSameCustomerCartSnapshot(
              [item],
              [{ ...lines[index]!, id: item.id }],
            ),
          )
        ) {
          return;
        }
        if (!existing && lines.length === 0) return;
        const cartId =
          existing?.id ??
          (await tx.insert(cart).values({ userId }).returning())[0]!.id;
        await tx
          .update(cart)
          .set({ mode, directShopId })
          .where(eq(cart.id, cartId));
        await tx.delete(cartItem).where(eq(cartItem.cartId, cartId));
        if (lines.length > 0) {
          // Oldest first, so the ids keep the order.
          await tx
            .insert(cartItem)
            .values(lines.toReversed().map((line) => ({ ...line, cartId })));
        }
      });

      return { notices, cart: await loadCustomerCart(userId) };
    }),

  /** Does the seller typed or scanned at checkout have the whole cart? */
  checkSeller: consumerProcedure
    .route({
      method: "POST",
      path: "/customer/cart/seller",
      tags: ["Customer"],
      summary: "Check a cart against one seller's stock",
    })
    .input(
      z.object({
        seller: z.string().trim().min(1).max(300),
        lines: z
          .array(
            z.object({
              productId: z.number().int().positive(),
              variantId: z.number().int().positive(),
              quantity: z.number().int().min(1).max(1_000_000),
              cylinderSaleMode: z.enum(["new", "exchange"]),
            }),
          )
          .max(200),
      }),
    )
    .handler(async ({ input }) => {
      const seller = await findSeller(input.seller);
      if (!seller) {
        throw new ORPCError("NOT_FOUND", {
          message: "No seller has this ID.",
        });
      }
      const [codes, lines] = await Promise.all([
        sellerCodes([seller.id]),
        checkSellerCart(seller.id, input.lines),
      ]);
      return {
        seller: { ...seller, code: codes.get(seller.id) ?? null },
        lines,
      };
    }),

  /** Update cart item quantity */
  updateCartItem: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/cart/update",
      tags: ["Customer"],
      summary: "Update cart item quantity",
    })
    .input(
      z.object({
        cartItemId: z.number().int().positive(),
        quantity: z.number().int().min(0),
        cylinderSaleMode: z.enum(["new", "exchange"]).optional(),
        /** Another size of the same product (client 2026-12-21). */
        variantId: z.number().int().positive().optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      return db.transaction(async (tx) => {
        await lockCustomerCart(tx, userId);

        const cartLine = await tx.query.cartItem.findFirst({
          where: eq(cartItem.id, input.cartItemId),
          with: {
            cart: true,
            product: true,
            variant: { with: { catalogVariant: true } },
          },
        });
        if (!cartLine || cartLine.cart.userId !== userId) {
          throw new ORPCError("NOT_FOUND", { message: "Cart item not found" });
        }
        const sizeChanged =
          input.variantId != null && input.variantId !== cartLine.variantId;
        const newVariant = sizeChanged
          ? await tx.query.productVariant.findFirst({
              where: and(
                eq(productVariant.id, input.variantId!),
                eq(productVariant.productId, cartLine.productId),
              ),
              with: { catalogVariant: true },
            })
          : null;
        if (sizeChanged && !newVariant) {
          throw new ORPCError("NOT_FOUND", {
            message: "This size is no longer available",
          });
        }
        const item = newVariant
          ? { ...cartLine, variantId: newVariant.id, variant: newVariant }
          : cartLine;

        if (input.quantity < 1) {
          await tx.delete(cartItem).where(eq(cartItem.id, input.cartItemId));
          const remaining = await tx.query.cartItem.findFirst({
            where: eq(cartItem.cartId, item.cartId),
            columns: { id: true },
          });
          if (!remaining) {
            await tx
              .update(cart)
              .set({ mode: null, directShopId: null })
              .where(eq(cart.id, item.cartId));
          }
          return { success: true, message: "Item removed from cart" };
        }

        let effectiveUnitPrice: string | undefined;
        let cylinderSaleMode = input.cylinderSaleMode ?? item.cylinderSaleMode;
        if (item.shopId) {
          if (!item.variantId) {
            throw new ORPCError("NOT_FOUND", {
              message: "Retailer product option not found",
            });
          }
          const snapshot = await getRetailerCartInventorySnapshot(
            {
              shopId: item.shopId,
              productId: item.productId,
              variantId: item.variantId,
            },
            tx,
          );
          const decision = requireSellableRetailerCartDecision(
            getRetailerCartDecision(snapshot, {
              shopId: item.shopId,
              productId: item.productId,
              variantId: item.variantId,
              requestedQuantity: input.quantity,
              existingQuantity: 0,
            }),
          );
          // The picked size may not be sold as Exchange.
          if (sizeChanged && !retailerCylinderExchangeAvailable(snapshot)) {
            cylinderSaleMode = "new";
          }
          try {
            effectiveUnitPrice = resolveRetailerCylinderSale({
              newUnitPrice: decision.retailPrice,
              exchangeEnabled: retailerCylinderExchangeAvailable(snapshot),
              exchangeCreditAmount: snapshot?.exchangeCreditAmount ?? "0",
              requestedMode: cylinderSaleMode,
              quantity: input.quantity,
            }).effectiveUnitPrice;
          } catch (error) {
            throw new ORPCError("BAD_REQUEST", {
              message:
                error instanceof Error
                  ? error.message
                  : "Cylinder sale configuration is invalid",
            });
          }
        } else {
          if (
            !item.variant ||
            !isOpenOrderReferenceSelectionEligible({
              product: item.product,
              variant: item.variant,
            })
          ) {
            throw new ORPCError("BAD_REQUEST", {
              message: "This reference variant is no longer orderable.",
            });
          }
          if (sizeChanged && !item.variant.exchangeEnabled) {
            cylinderSaleMode = "new";
          }
          const referencePricesByProduct =
            await getReferenceVariantPricesByProduct([item.variant], tx);
          try {
            effectiveUnitPrice = resolveRetailerCylinderSale({
              newUnitPrice: getCanonicalReferenceVariantPrice(
                item.variant,
                referencePricesByProduct,
              ),
              exchangeEnabled: Boolean(item.variant.exchangeEnabled),
              exchangeCreditAmount: item.variant.exchangeCreditAmount ?? "0",
              requestedMode: cylinderSaleMode,
              quantity: input.quantity,
            }).effectiveUnitPrice;
          } catch (error) {
            throw new ORPCError("BAD_REQUEST", {
              message:
                error instanceof Error
                  ? error.message
                  : "Reference cylinder pricing is invalid.",
            });
          }
        }

        if (sizeChanged || cylinderSaleMode !== item.cylinderSaleMode) {
          const sibling = await tx.query.cartItem.findFirst({
            where: and(
              eq(cartItem.cartId, item.cartId),
              eq(cartItem.productId, item.productId),
              item.variantId
                ? eq(cartItem.variantId, item.variantId)
                : isNull(cartItem.variantId),
              item.shopId
                ? eq(cartItem.shopId, item.shopId)
                : isNull(cartItem.shopId),
              eq(cartItem.cylinderSaleMode, cylinderSaleMode),
              ne(cartItem.id, item.id),
            ),
          });
          if (sibling) {
            await tx
              .update(cartItem)
              .set({
                quantity: sibling.quantity + input.quantity,
                ...(effectiveUnitPrice ? { price: effectiveUnitPrice } : {}),
              })
              .where(eq(cartItem.id, sibling.id));
            await tx.delete(cartItem).where(eq(cartItem.id, item.id));
            return { success: true, message: "Cart lines merged" };
          }
        }

        await tx
          .update(cartItem)
          .set({
            quantity: input.quantity,
            ...(effectiveUnitPrice ? { price: effectiveUnitPrice } : {}),
            cylinderSaleMode,
            ...(sizeChanged ? { variantId: item.variantId } : {}),
          })
          .where(eq(cartItem.id, input.cartItemId));

        return { success: true, message: "Cart updated" };
      });
    }),

  /** Remove item from cart */
  removeFromCart: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/cart/remove",
      tags: ["Customer"],
      summary: "Remove item from cart",
    })
    .input(z.object({ cartItemId: z.number() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      return db.transaction(async (tx) => {
        await lockCustomerCart(tx, userId);
        const item = await tx.query.cartItem.findFirst({
          where: eq(cartItem.id, input.cartItemId),
          with: { cart: true },
        });
        if (!item || item.cart.userId !== userId) {
          throw new ORPCError("NOT_FOUND", { message: "Cart item not found" });
        }

        await tx.delete(cartItem).where(eq(cartItem.id, input.cartItemId));
        const remaining = await tx.query.cartItem.findFirst({
          where: eq(cartItem.cartId, item.cartId),
          columns: { id: true },
        });
        if (!remaining) {
          await tx
            .update(cart)
            .set({ mode: null, directShopId: null })
            .where(eq(cart.id, item.cartId));
        }
        return { success: true, message: "Item removed from cart" };
      });
    }),

  /** Clear entire cart */
  clearCart: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/cart/clear",
      tags: ["Customer"],
      summary: "Clear cart",
    })
    .handler(async ({ context }) => {
      const userId = context.session.user.id;
      return db.transaction(async (tx) => {
        await lockCustomerCart(tx, userId);
        const userCart = await tx.query.cart.findFirst({
          where: eq(cart.userId, userId),
        });
        if (userCart) {
          await tx.delete(cartItem).where(eq(cartItem.cartId, userCart.id));
          await tx
            .update(cart)
            .set({ mode: null, directShopId: null })
            .where(eq(cart.id, userCart.id));
        }
        return { success: true, message: "Cart cleared" };
      });
    }),

  // ── Orders ───────────────────────────────────────────────────

  /** Place a new order from cart */
  placeOrder: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/orders",
      tags: ["Customer"],
      summary: "Place order from cart",
    })
    .input(
      z.object({
        shippingInfo: shippingInfoSchema,
        paymentMethod: checkoutPaymentMethodSchema.default("cash_on_delivery"),
        checkout: checkoutSubmissionSchema.optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      if (input.checkout?.idempotencyKey) {
        const existingOrder = await db.query.order.findFirst({
          where: and(
            eq(order.userId, userId),
            eq(order.checkoutIdempotencyKey, input.checkout.idempotencyKey),
          ),
          columns: { id: true, orderNumber: true },
        });
        if (existingOrder) {
          return { success: true, order: existingOrder, idempotent: true };
        }
      }

      // Get cart
      const userCart = await db.query.cart.findFirst({
        where: eq(cart.userId, userId),
        with: {
          items: {
            orderBy: NEWEST_CART_LINE_FIRST,
            with: {
              product: true,
              variant: { with: { sourceVariantOption: true } },
            },
          },
        },
      });

      if (!userCart || userCart.items.length === 0) {
        throw new ORPCError("BAD_REQUEST", { message: "Your cart is empty" });
      }
      if (
        context.session.user.role === "consumer" &&
        userCart.mode !== "direct"
      ) {
        throw new ORPCError("CONFLICT", {
          message: "Use Request offers to check out an open-order cart.",
        });
      }
      if (userCart.mode === "direct") {
        if (!userCart.directShopId) {
          throw new ORPCError("BAD_REQUEST", {
            message: "This direct cart is missing its retailer.",
          });
        }
        const activeRetailer = await db.query.user.findFirst({
          where: and(
            eq(user.id, userCart.directShopId),
            eq(user.role, "shop_owner"),
            eq(user.sellerStatus, "approved"),
          ),
          columns: { id: true },
        });
        if (!activeRetailer) {
          throw new ORPCError("BAD_REQUEST", {
            message: "The selected retailer is no longer available.",
          });
        }
      }

      const cartSource = resolveCustomerCartSource(
        userCart.items.map((item) => item.shopId),
      );
      if (cartSource.kind === "mixed") {
        throw new ORPCError("CONFLICT", {
          message:
            "Your cart must contain products from one retailer only, or only products without a retailer.",
        });
      }
      if (
        cartSource.kind === "retailer" &&
        context.session.user.role !== "consumer"
      ) {
        throw new ORPCError("FORBIDDEN", {
          message:
            "Retailer storefront carts can only be placed through a consumer account.",
        });
      }

      const retailerInventoryByKey = await getRetailerCartInventorySnapshots(
        userCart.items.flatMap((item) =>
          item.shopId && item.variantId
            ? [
                {
                  shopId: item.shopId,
                  productId: item.productId,
                  variantId: item.variantId,
                },
              ]
            : [],
        ),
      );

      // Check each line can be ordered & build order items. The retailer's
      // stock never limits a consumer's order (user 2026-12-23).
      const orderItems: Array<{
        cartItemId: number;
        productId: number;
        variantId: number | null;
        shopId: string | null;
        productName: string;
        productImage: string;
        productSize: string;
        quantity: number;
        quantityUnit: string | null;
        inventoryUnit: string | null;
        conversionFactor: string;
        inventoryQty: string;
        unitPrice: string;
        totalPrice: string;
        cylinderSaleMode: "new" | "exchange";
        newUnitPrice: string;
        exchangeCreditAmount: string;
        expectedEmptyPackQty: number;
      }> = [];

      let totalWeightKg = 0;

      for (const item of userCart.items) {
        if (!item.product)
          throw new ORPCError("BAD_REQUEST", {
            message: "Product not found for cart item",
          });
        const isDirectItem =
          userCart.mode === "direct" &&
          item.shopId != null &&
          item.variantId != null;
        if (!isDirectItem && !item.product.inStock)
          throw new ORPCError("BAD_REQUEST", {
            message: `${item.product.name} is out of stock`,
          });
        if (
          isDirectItem &&
          (item.product.creatorSource !== "shop" ||
            item.product.createdById !== item.shopId ||
            item.shopId !== userCart.directShopId ||
            item.product.status !== "active" ||
            (item.product.visibility !== "public" &&
              item.product.visibility !== "unlisted") ||
            (item.product.scheduledAt != null &&
              item.product.scheduledAt > new Date()) ||
            item.variant?.productId !== item.productId ||
            item.variant?.isActive !== true)
        ) {
          throw new ORPCError("BAD_REQUEST", {
            message: `${item.product.name} is not owned by the selected retailer`,
          });
        }

        // B2B orders (shop_owner) MUST have a variant selected
        if (context.session.user.role === "shop_owner" && !item.variantId) {
          throw new ORPCError("BAD_REQUEST", {
            message: `Please select a variant for ${item.product.name} before placing a B2B order`,
          });
        }

        const retailerInventory =
          item.shopId && item.variantId
            ? retailerInventoryByKey.get(
                getRetailerCartInventoryKey({
                  shopId: item.shopId,
                  productId: item.productId,
                  variantId: item.variantId,
                }),
              )
            : undefined;
        const stockDecision = getCustomerOrderLineDecision(retailerInventory, {
          shopId: item.shopId,
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
          referenceProductInStock: item.product.inStock,
          referenceAvailableQuantity: item.variant?.stockQuantity ?? null,
        });
        if (!stockDecision.ok) {
          if (stockDecision.source === "reference") {
            throw new ORPCError("BAD_REQUEST", {
              message:
                stockDecision.reason === "insufficient_stock"
                  ? `Insufficient stock for ${item.product.name}. Available: ${stockDecision.availableQuantity}`
                  : `${item.product.name} is out of stock`,
            });
          }

          throw new ORPCError("BAD_REQUEST", {
            message:
              stockDecision.reason === "invalid_quantity"
                ? `The quantity for ${item.product.name} does not match this retailer's order rules`
                : `${item.product.name} is no longer available from this retailer`,
          });
        }

        const operations = item.variant?.sourceVariantOption
          ? resolveVariantOperations(item.variant.sourceVariantOption)
          : null;
        if (
          operations &&
          !operations.allowsDecimal &&
          !Number.isInteger(item.quantity)
        ) {
          throw new ORPCError("BAD_REQUEST", {
            message: `${item.product.name} must be ordered in whole ${operations.operationalUnit} quantities`,
          });
        }

        let cylinderSale: ReturnType<typeof resolveRetailerCylinderSale> = {
          mode: "new",
          newUnitPrice: item.price,
          exchangeCreditAmount: "0.00",
          effectiveUnitPrice: item.price,
          expectedEmptyPackQty: 0,
          lineTotal: (Number(item.price) * item.quantity).toFixed(2),
        };
        if (stockDecision.source === "retailer") {
          try {
            cylinderSale = resolveRetailerCylinderSale({
              newUnitPrice: stockDecision.retailPrice,
              exchangeEnabled:
                retailerCylinderExchangeAvailable(retailerInventory),
              exchangeCreditAmount:
                retailerInventory?.exchangeCreditAmount ?? "0",
              requestedMode: item.cylinderSaleMode,
              quantity: item.quantity,
            });
          } catch (error) {
            throw new ORPCError("BAD_REQUEST", {
              message:
                error instanceof Error
                  ? `${item.product.name}: ${error.message}`
                  : `${item.product.name} has an invalid cylinder sale configuration`,
            });
          }
        }
        const effectiveUnitPrice = cylinderSale.effectiveUnitPrice;
        const itemTotal = Number(cylinderSale.lineTotal);
        const weightPerUnit = item.variant
          ? Number(item.variant.weightKg)
          : parseWeightFromSize(item.product.size);
        totalWeightKg += weightPerUnit * item.quantity;

        orderItems.push({
          cartItemId: item.id,
          productId: item.productId,
          variantId: item.variantId ?? null,
          shopId: item.shopId ?? null,
          productName: item.product.name,
          productImage: item.product.image,
          productSize: item.variant?.quantitySelectorLabel ?? item.product.size,
          quantity: item.quantity,
          quantityUnit:
            operations?.operationalUnit ||
            item.variant?.orderUnit ||
            item.variant?.packType ||
            null,
          inventoryUnit:
            operations?.operationalUnit ||
            item.variant?.orderUnit ||
            item.variant?.packType ||
            null,
          conversionFactor: "1",
          inventoryQty: String(item.quantity),
          unitPrice: effectiveUnitPrice,
          totalPrice: itemTotal.toFixed(2),
          cylinderSaleMode: cylinderSale.mode,
          newUnitPrice: cylinderSale.newUnitPrice,
          exchangeCreditAmount: cylinderSale.exchangeCreditAmount,
          expectedEmptyPackQty: cylinderSale.expectedEmptyPackQty,
        });
      }

      const checkoutSelection = {
        deliveryMode: input.checkout?.deliveryMode ?? ("courier" as const),
        paymentPlan:
          input.checkout?.paymentPlan ??
          (input.paymentMethod === null ||
          input.paymentMethod === "cash_on_delivery"
            ? ("pay_later" as const)
            : ("pay_now" as const)),
        partialAmount: input.checkout?.partialAmount,
      };
      try {
        assertCheckoutPaymentSelectionAllowed({
          paymentMethod: input.paymentMethod,
          paymentPlan: checkoutSelection.paymentPlan,
        });
      } catch (error) {
        throw new ORPCError("BAD_REQUEST", {
          message:
            error instanceof Error
              ? error.message
              : "The payment selection is invalid",
        });
      }
      const sellerId = userCart.directShopId ?? "bikalpo-platform";
      const [configuration, promotion] =
        await Promise.all([
          getSellerCheckoutConfiguration(sellerId),
          getCheckoutPromotionRecord({
            sellerId,
            code: input.checkout?.promotionCode,
          }),
        ]);
      if (
        (checkoutSelection.deliveryMode === "self_pickup" &&
          !configuration.allowSelfPickup) ||
        (checkoutSelection.deliveryMode === "courier" &&
          !configuration.allowCourier)
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message: "The selected delivery method is not available",
        });
      }
      const deliveryFees = await getRetailDeliveryFees({
        area: input.shippingInfo.area,
        configuration,
        deliveryMode: checkoutSelection.deliveryMode,
        lines: orderItems,
        totalWeightKg,
      });
      let checkoutQuote: ReturnType<typeof buildCheckoutQuote>;
      try {
        checkoutQuote = buildCheckoutQuote({
          audience: "retail",
          sellerId,
          lines: orderItems.map((item) => ({
            key: `${item.cartItemId}:${item.variantId ?? "base"}:${item.cylinderSaleMode}`,
            quantity: item.quantity,
            unitPrice: Number(item.unitPrice),
          })),
          deliveryMode: checkoutSelection.deliveryMode,
          paymentPlan: checkoutSelection.paymentPlan,
          partialAmount: checkoutSelection.partialAmount,
          allowRetailDeposits: configuration.allowRetailDeposits,
          ...deliveryFees,
          taxPercentage: configuration.taxPercentage,
          promotion,
        });
        assertCheckoutQuoteMatches({
          expectedVersion: input.checkout?.quoteVersion,
          expectedExpiresAt: input.checkout?.quoteExpiresAt,
          quote: checkoutQuote,
        });
      } catch (error) {
        throw new ORPCError("CONFLICT", {
          message:
            error instanceof Error
              ? error.message
              : "Checkout totals could not be confirmed",
        });
      }
      const shippingCost =
        checkoutQuote.totals.deliveryFee + checkoutQuote.totals.shippingFee;
      // Compute area fields from consumer location
      const consumerLat = input.shippingInfo.lat
        ? parseFloat(input.shippingInfo.lat)
        : null;
      const consumerLng = input.shippingInfo.lng
        ? parseFloat(input.shippingInfo.lng)
        : null;
      const areaFields = await computeOrderAreaFields(consumerLat, consumerLng);
      const appliedRetailerOffer =
        cartSource.kind === "retailer"
          ? await evaluateRetailerOffer({
              shopId: cartSource.shopId,
              lines: orderItems
                .filter(
                  (item): item is typeof item & { variantId: number } =>
                    item.variantId != null,
                )
                .map((item) => ({
                  variantId: item.variantId,
                  productId: item.productId,
                  quantity: item.quantity,
                  unitPrice: Number(item.unitPrice),
                  lineTotal: Number(item.totalPrice),
                })),
              customerKey: `consumer:${userId}`,
              areaId:
                areaFields.matchedAreaId ?? areaFields.consumerAreaId ?? null,
            })
          : null;
      const offerDiscount = appliedRetailerOffer?.discountAmount ?? 0;
      const total = Math.max(
        checkoutQuote.totals.grandTotal - offerDiscount,
        0,
      );
      const initialPaymentAmount = Math.min(
        checkoutQuote.initialPaymentAmount,
        total,
      );
      const projectedDueAfterPayment = Math.max(
        0,
        total - initialPaymentAmount,
      );

      // Transaction: create order, deduct stock, clear cart
      const result = await db.transaction(async (tx) => {
        await lockCustomerCart(tx, userId);

        // Re-check the cart under the same lock used by every cart mutation. This
        // prevents a late addition from being omitted and then cleared, and
        // prevents two concurrent placement requests from creating duplicates:
        // the first one empties the cart, so the second no longer matches.
        // Buyers may have any number of unfinished orders at once.
        await assertCustomerCartSnapshot(tx, userCart.id, userCart.items);

        // Auto-tag order type based on user role
        const orderType =
          context.session.user.role === "shop_owner"
            ? ("b2b" as const)
            : ("b2c" as const);

        // For B2C orders: use the already validated single cart source.
        const b2cShopId =
          orderType === "b2c" && cartSource.kind === "retailer"
            ? cartSource.shopId
            : null;

        const [newOrder] = await tx
          .insert(order)
          .values({
            orderNumber: await nextOrderNumber(),
            userId,
            orderType,
            shopId: b2cShopId,
            subtotal: checkoutQuote.totals.itemsTotal.toFixed(2),
            shippingCost: shippingCost.toFixed(2),
            discount: (
              checkoutQuote.totals.totalDiscount + offerDiscount
            ).toFixed(2),
            total: total.toFixed(2),
            productDiscount: (
              checkoutQuote.totals.productDiscount + offerDiscount
            ).toFixed(2),
            couponDiscount: checkoutQuote.totals.couponDiscount.toFixed(2),
            rewardDiscount: checkoutQuote.totals.rewardDiscount.toFixed(2),
            taxAmount: checkoutQuote.totals.taxAmount.toFixed(2),
            deliveryFee: checkoutQuote.totals.deliveryFee.toFixed(2),
            shippingFee: checkoutQuote.totals.shippingFee.toFixed(2),
            paidAmount: "0.00",
            dueAmount: total.toFixed(2),
            returnAmount: "0.00",
            promotionCode: checkoutQuote.promotionCode,
            status: "pending",
            paymentStatus: "pending",
            paymentMethod: orderPaymentMethod(input.paymentMethod),
            paymentPlan: checkoutQuote.paymentPlan,
            deliveryMode: checkoutQuote.deliveryMode,
            checkoutQuoteVersion: checkoutQuote.version,
            checkoutQuoteExpiresAt: new Date(checkoutQuote.expiresAt),
            checkoutIdempotencyKey: input.checkout?.idempotencyKey,
            shippingName: input.shippingInfo.name,
            shippingPhone: input.shippingInfo.phone,
            shippingEmail: input.shippingInfo.email,
            shippingAddress: input.shippingInfo.address,
            shippingCity: input.shippingInfo.city,
            shippingArea: input.shippingInfo.area,
            shippingPostalCode: input.shippingInfo.postalCode,
            invoiceName:
              input.checkout?.invoiceContact?.name ?? input.shippingInfo.name,
            invoicePhone:
              input.checkout?.invoiceContact?.phone ?? input.shippingInfo.phone,
            invoiceEmail:
              input.checkout?.invoiceContact?.email || input.shippingInfo.email,
            customerNote: input.shippingInfo.customerNote,
            // Populate area fields from consumer location
            ...(areaFields.consumerAreaId && {
              consumerAreaId: areaFields.consumerAreaId,
            }),
            ...(areaFields.matchedAreaId && {
              matchedAreaId: areaFields.matchedAreaId,
            }),
            ...(areaFields.locationLat && {
              locationLat: areaFields.locationLat,
            }),
            ...(areaFields.locationLng && {
              locationLng: areaFields.locationLng,
            }),
          })
          .returning();

        await tx.insert(orderItem).values(
          orderItems.map((oi) => ({
            orderId: newOrder!.id,
            productId: oi.productId,
            variantId: oi.variantId,
            productName: oi.productName,
            productImage: oi.productImage,
            productSize: oi.productSize,
            quantity: oi.quantity,
            quantityUnit: oi.quantityUnit,
            inventoryUnit: oi.inventoryUnit,
            conversionFactor: oi.conversionFactor,
            inventoryQty: oi.inventoryQty,
            unitPrice: oi.unitPrice,
            totalPrice: oi.totalPrice,
            cylinderSaleMode: oi.cylinderSaleMode,
            newUnitPrice: oi.newUnitPrice,
            exchangeCreditAmount: oi.exchangeCreditAmount,
            expectedEmptyPackQty: oi.expectedEmptyPackQty,
          })),
        );
        if (appliedRetailerOffer && b2cShopId) {
          await tx.insert(retailerOfferApplication).values({
            retailerOfferId: appliedRetailerOffer.offerId,
            shopId: b2cShopId,
            orderId: newOrder!.id,
            customerKey: `consumer:${userId}`,
            discountAmount: appliedRetailerOffer.discountAmount.toFixed(2),
            salesAmount: appliedRetailerOffer.salesAmount.toFixed(2),
          });
        }

        if (promotion) {
          const consumedPromotion = await tx
            .update(checkoutPromotion)
            .set({
              usedCount: sql`${checkoutPromotion.usedCount} + 1`,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(checkoutPromotion.id, promotion.id),
                eq(checkoutPromotion.isActive, true),
                or(
                  isNull(checkoutPromotion.usageLimit),
                  sql`${checkoutPromotion.usedCount} < ${checkoutPromotion.usageLimit}`,
                ),
              ),
            )
            .returning({ id: checkoutPromotion.id });
          if (consumedPromotion.length !== 1) {
            throw new ORPCError("CONFLICT", {
              message: "The promotion is no longer available",
            });
          }
          await tx.insert(checkoutPromotionRedemption).values({
            promotionId: promotion.id,
            orderId: newOrder!.id,
            userId,
            codeSnapshot: checkoutQuote.promotionCode!,
            discountAmount: checkoutQuote.totals.couponDiscount.toFixed(2),
            metadata: JSON.stringify({ audience: "retail" }),
          });
        }

        if (initialPaymentAmount > 0 && input.paymentMethod) {
          await tx.insert(payment).values({
            orderId: newOrder!.id,
            idempotencyKey: input.checkout?.idempotencyKey
              ? `${input.checkout.idempotencyKey}:initial`
              : undefined,
            paymentMethod: input.paymentMethod,
            paymentProvider: checkoutPaymentProvider(input.paymentMethod),
            referenceNo: input.checkout?.paymentReference || null,
            status: "pending",
            amount: initialPaymentAmount.toFixed(2),
          });
        }

        // Deduct from the validated cart source. Every retailer line goes
        // through the exact shop/product/variant writer in this transaction.
        if (cartSource.kind === "retailer") {
          try {
            await deductRetailerOrderStock(
              createRetailerOrderStockWriter(tx),
              cartSource.shopId,
              orderItems,
            );
          } catch (error) {
            if (error instanceof RetailerOrderStockError) {
              throw new ORPCError("BAD_REQUEST", { message: error.message });
            }
            throw error;
          }
        } else {
          for (const oi of orderItems) {
            if (!oi.variantId) continue;
            await tx
              .update(productVariant)
              .set({
                stockQuantity: sql`${productVariant.stockQuantity} - ${oi.quantity}`,
              })
              .where(eq(productVariant.id, oi.variantId));
          }
        }

        // Clear cart
        await tx.delete(cartItem).where(eq(cartItem.cartId, userCart.id));
        await tx
          .update(cart)
          .set({ mode: null, directShopId: null })
          .where(eq(cart.id, userCart.id));

        return newOrder!;
      });

      return {
        success: true,
        order: { id: result.id, orderNumber: result.orderNumber },
        checkout: {
          quoteVersion: checkoutQuote.version,
          grandTotal: total,
          amountToPay: initialPaymentAmount,
          projectedDueAfterPayment,
          paymentRequired: initialPaymentAmount > 0,
        },
      };
    }),

  /** Cancel a consumer order before invoicing. */
  cancelOrder: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/orders/{orderId}/cancel",
      tags: ["Customer"],
      summary: "Cancel an order before invoicing",
    })
    .input(z.object({ orderId: z.number() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      const orderData = await db.query.order.findFirst({
        where: and(eq(order.id, input.orderId), eq(order.userId, userId)),
        with: { items: true },
      });

      if (!orderData)
        throw new ORPCError("NOT_FOUND", { message: "Order not found" });
      if (
        !["pending", "confirmed", "ready_for_dispatch"].includes(
          orderData.status,
        )
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Only orders that have not been invoiced can be cancelled",
        });
      }

      await db.transaction(async (tx) => {
        const cancelled = await tx
          .update(order)
          .set({ status: "cancelled", cancelledAt: new Date() })
          .where(
            and(
              eq(order.id, input.orderId),
              eq(order.status, orderData.status),
            ),
          )
          .returning({ id: order.id });
        if (cancelled.length === 0) {
          throw new ORPCError("BAD_REQUEST", {
            message: "Order was already updated by another request",
          });
        }
        await tx
          .delete(retailerOfferApplication)
          .where(eq(retailerOfferApplication.orderId, input.orderId));

        // Restore the same source that was persisted on the order.
        if (orderData.shopId) {
          try {
            await restoreRetailerOrderStock(
              createRetailerOrderStockWriter(tx),
              orderData.shopId,
              orderData.items,
            );
          } catch (error) {
            if (error instanceof RetailerOrderStockError) {
              throw new ORPCError("BAD_REQUEST", { message: error.message });
            }
            throw error;
          }
        } else {
          for (const item of orderData.items) {
            if (item.variantId) {
              await tx
                .update(productVariant)
                .set({
                  stockQuantity: sql`${productVariant.stockQuantity} + ${item.quantity}`,
                })
                .where(eq(productVariant.id, item.variantId));
            }
          }
        }
      });

      return { success: true, message: "Order cancelled" };
    }),

  // ── Reviews ──────────────────────────────────────────────────

  /** Create a product review */
  createReview: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/reviews",
      tags: ["Customer"],
      summary: "Create product review",
    })
    .input(
      z.object({
        productId: z.number().int().positive(),
        rating: z.number().int().min(1).max(5),
        title: z.string().trim().max(100).optional(),
        comment: z.string().trim().min(1).max(1000),
      }),
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      // A purchase is no longer required to review. We still record whether
      // the reviewer has an order for the product so verified-purchase labels
      // remain accurate for both consumers and retailers.
      const ordered = await db
        .select({ orderId: order.id })
        .from(order)
        .innerJoin(orderItem, eq(orderItem.orderId, order.id))
        .where(
          and(
            eq(order.userId, userId),
            eq(orderItem.productId, input.productId),
          ),
        )
        .limit(1);

      const [review] = await db
        .insert(productReview)
        .values({
          productId: input.productId,
          userId,
          rating: input.rating,
          title: input.title || null,
          comment: input.comment,
          isVerifiedPurchase: ordered.length > 0,
        })
        .returning();

      return { success: true, review };
    }),

  /** Update one of the current user's product reviews */
  updateReview: protectedProcedure
    .route({
      method: "PATCH",
      path: "/customer/reviews/{reviewId}",
      tags: ["Customer"],
      summary: "Update product review",
    })
    .input(
      z.object({
        reviewId: z.number().int().positive(),
        rating: z.number().int().min(1).max(5),
        title: z.string().trim().max(100).optional(),
        comment: z.string().trim().min(1).max(1000),
      }),
    )
    .handler(async ({ context, input }) => {
      const [review] = await db
        .update(productReview)
        .set({
          rating: input.rating,
          title: input.title || null,
          comment: input.comment,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(productReview.id, input.reviewId),
            eq(productReview.userId, context.session.user.id),
          ),
        )
        .returning();

      if (!review) {
        throw new ORPCError("NOT_FOUND", {
          message:
            "Review not found or you do not have permission to update it",
        });
      }

      return { success: true, review };
    }),

  // ── Addresses ────────────────────────────────────────────────

  /** Add a new address */
  addAddress: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/addresses",
      tags: ["Customer"],
      summary: "Add address",
    })
    .input(addressFormSchema)
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      if (input.isDefault) {
        await db
          .update(address)
          .set({ isDefault: false })
          .where(eq(address.userId, userId));
      }

      const existing = await db.query.address.findFirst({
        where: eq(address.userId, userId),
      });

      const [newAddr] = await db
        .insert(address)
        .values({
          userId,
          label: input.label,
          recipientName: input.recipientName,
          phone: input.phone,
          address: input.address,
          city: input.city,
          area: input.area || null,
          postalCode: input.postalCode || null,
          lat: input.lat || null,
          lng: input.lng || null,
          isDefault: input.isDefault || !existing,
        })
        .returning();

      return { success: true, address: newAddr };
    }),

  /** Update an address */
  updateAddress: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/addresses/{id}/update",
      tags: ["Customer"],
      summary: "Update address",
    })
    .input(addressFormSchema.extend({ id: z.number() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const { id, ...data } = input;

      const existing = await db.query.address.findFirst({
        where: and(eq(address.id, id), eq(address.userId, userId)),
      });
      if (!existing)
        throw new ORPCError("NOT_FOUND", { message: "Address not found" });

      if (data.isDefault) {
        await db
          .update(address)
          .set({ isDefault: false })
          .where(eq(address.userId, userId));
      }

      // This form has no division, district or upazila, so the saved ones no
      // longer fit an address that moved.
      const moved =
        data.city !== existing.city || (data.area || null) !== existing.area;

      const [updated] = await db
        .update(address)
        .set({
          label: data.label,
          recipientName: data.recipientName,
          phone: data.phone,
          address: data.address,
          city: data.city,
          ...(moved ? { division: null, district: null, upazila: null } : {}),
          area: data.area || null,
          postalCode: data.postalCode || null,
          lat: data.lat || null,
          lng: data.lng || null,
          isDefault: data.isDefault ?? existing.isDefault,
          updatedAt: new Date(),
        })
        .where(eq(address.id, id))
        .returning();

      return { success: true, address: updated };
    }),

  /** Delete an address */
  deleteAddress: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/addresses/{id}/delete",
      tags: ["Customer"],
      summary: "Delete address",
    })
    .input(z.object({ id: z.number() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      const existing = await db.query.address.findFirst({
        where: and(eq(address.id, input.id), eq(address.userId, userId)),
      });
      if (!existing)
        throw new ORPCError("NOT_FOUND", { message: "Address not found" });

      await db.delete(address).where(eq(address.id, input.id));

      // If deleted was default, set first remaining as default
      if (existing.isDefault) {
        const remaining = await db.query.address.findFirst({
          where: eq(address.userId, userId),
          orderBy: [desc(address.createdAt)],
        });
        if (remaining) {
          await db
            .update(address)
            .set({ isDefault: true })
            .where(eq(address.id, remaining.id));
        }
      }

      return { success: true };
    }),

  /** Set default address */
  setDefaultAddress: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/addresses/{id}/default",
      tags: ["Customer"],
      summary: "Set default address",
    })
    .input(z.object({ id: z.number() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      const existing = await db.query.address.findFirst({
        where: and(eq(address.id, input.id), eq(address.userId, userId)),
      });
      if (!existing)
        throw new ORPCError("NOT_FOUND", { message: "Address not found" });

      await db
        .update(address)
        .set({ isDefault: false })
        .where(eq(address.userId, userId));
      await db
        .update(address)
        .set({ isDefault: true })
        .where(eq(address.id, input.id));

      return { success: true };
    }),

  // ── Profile ──────────────────────────────────────────────────

  /** Update customer profile */
  updateProfile: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/profile",
      tags: ["Customer"],
      summary: "Update customer profile",
    })
    .input(profileFormSchema)
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      const [existingProfile] = await db
        .select({ id: userProfile.id })
        .from(userProfile)
        .where(eq(userProfile.userId, userId))
        .limit(1);

      if (existingProfile) {
        await db
          .update(userProfile)
          .set({
            businessName: input.businessName,
            ownerName: input.ownerName,
            phoneNumber: input.phoneNumber || null,
            vatNumber: input.vatNumber || null,
            address: input.address || null,
            facebook: input.facebook || null,
            whatsapp: input.whatsapp || null,
          })
          .where(eq(userProfile.userId, userId));
      } else {
        await db.insert(userProfile).values({
          userId,
          businessName: input.businessName,
          ownerName: input.ownerName,
          phoneNumber: input.phoneNumber || null,
          vatNumber: input.vatNumber || null,
          address: input.address || null,
          facebook: input.facebook || null,
          whatsapp: input.whatsapp || null,
        });
      }

      return { success: true };
    }),

  /** Save the consumer's one-page profile: details and addresses together */
  saveMyProfile: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/profile/save",
      tags: ["Customer"],
      summary: "Save customer details and addresses",
    })
    .input(myProfileSchema)
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      await db.transaction(async (tx) => {
        // Two saves at once would each add an address to the same empty tab.
        const [person] = await tx
          .select({ name: user.name, phoneNumber: user.phoneNumber })
          .from(user)
          .where(eq(user.id, userId))
          .for("update");
        const saved = await tx.query.userProfile.findFirst({
          where: eq(userProfile.userId, userId),
        });
        const contact = {
          recipientName: input.ownerName,
          phone: input.phoneNumber,
        };

        const details = {
          ownerName: input.ownerName,
          phoneNumber: input.phoneNumber,
          whatsapp: input.whatsapp,
          // Left out by a page opened before these fields existed.
          ...(input.facebook === undefined
            ? {}
            : { facebook: input.facebook || null }),
          ...(input.instagram === undefined
            ? {}
            : { instagram: input.instagram || null }),
        };
        await tx
          .insert(userProfile)
          .values({ userId, ...details })
          .onConflictDoUpdate({ target: userProfile.userId, set: details });

        // Addresses saved for the person follow their new name and phone; one
        // saved for somebody else keeps its own.
        const oldName = saved?.ownerName || person?.name;
        const oldPhone = saved?.phoneNumber || person?.phoneNumber;
        if (oldName && oldPhone) {
          await tx
            .update(address)
            .set(contact)
            .where(
              and(
                eq(address.userId, userId),
                eq(address.recipientName, oldName),
                eq(address.phone, oldPhone),
              ),
            );
        }

        const rows = await tx.query.address.findMany({
          where: eq(address.userId, userId),
        });
        const tabs = pickProfileAddresses(rows);
        let hasDefault = rows.some((row) => row.isDefault);

        for (const { slot, isDefault, ...data } of input.addresses) {
          const existing = tabs[slot];
          const city = data.district || existing?.city;
          if (!city) {
            throw new ORPCError("BAD_REQUEST", {
              message: "Choose the district of the address",
            });
          }
          const makeDefault = isDefault || !hasDefault;
          if (makeDefault) {
            await tx
              .update(address)
              .set({ isDefault: false })
              .where(eq(address.userId, userId));
            hasDefault = true;
          }
          const values = {
            ...contact,
            label: PROFILE_ADDRESS_LABELS[slot],
            address: data.address,
            city,
            division: data.division || null,
            district: data.district || null,
            upazila: data.upazila || null,
            area: data.area || null,
            postalCode: data.postalCode || null,
            lat: data.lat || null,
            lng: data.lng || null,
            ...(makeDefault ? { isDefault: true } : {}),
          };
          if (existing) {
            await tx
              .update(address)
              .set({ ...values, updatedAt: new Date() })
              .where(eq(address.id, existing.id));
          } else {
            await tx.insert(address).values({ userId, ...values });
          }
        }
      });

      return { success: true };
    }),

  // ── Support Tickets ──────────────────────────────────────────

  /** Create a new support ticket */
  createSupportTicket: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/tickets",
      tags: ["Customer"],
      summary: "Create support ticket",
    })
    .input(
      z.object({
        subject: z.string().min(1).max(200),
        message: z.string().min(1),
        priority: z.enum(["low", "medium", "high"]).default("medium"),
      }),
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      const ticketNumber = `TKT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

      const [newTicket] = await db
        .insert(supportTicket)
        .values({
          ticketNumber,
          customerId: userId,
          subject: input.subject,
          message: input.message,
          priority: input.priority,
          status: "open",
        })
        .returning();

      return { success: true, ticket: newTicket };
    }),

  /** Add a reply to a support ticket */
  addTicketReply: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/tickets/{ticketId}/reply",
      tags: ["Customer"],
      summary: "Add ticket reply",
    })
    .input(
      z.object({
        ticketId: z.number(),
        message: z.string().min(1),
      }),
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;

      // Verify ticket ownership
      const [ticket] = await db
        .select()
        .from(supportTicket)
        .where(eq(supportTicket.id, input.ticketId));

      if (!ticket || ticket.customerId !== userId) {
        throw new ORPCError("NOT_FOUND", {
          message: "Ticket not found or unauthorized",
        });
      }

      const [newReply] = await db
        .insert(supportTicketReply)
        .values({
          ticketId: input.ticketId,
          userId,
          message: input.message,
          isStaffReply: false,
        })
        .returning();

      // Update ticket timestamp
      await db
        .update(supportTicket)
        .set({ updatedAt: new Date() })
        .where(eq(supportTicket.id, input.ticketId));

      return { success: true, reply: newReply };
    }),

  // ── Estimate Conversion ─────────────────────────────────────

  /** Convert an estimate to an order */
  convertEstimateToOrder: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/estimates/convert",
      tags: ["Customer"],
      summary: "Convert an approved estimate to an order",
    })
    .input(
      estimateOrderAcceptSchema.extend({
        estimateId: z.number().int().positive(),
      }),
    )
    .handler(async ({ input, context }) => {
      const userId = context.session.user.id;
      const { estimateId, ...orderInput } = input;

      return convertEstimateToB2bOrder({
        estimateId,
        receiverId: userId,
        order: orderInput,
      });
    }),

  /** The buyer rejects an estimate they received (client 2026-12-14). */
  rejectEstimate: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/estimates/{estimateId}/reject",
      tags: ["Customer"],
      summary: "Reject a received estimate",
    })
    .input(z.object({ estimateId: z.number().int().positive() }))
    .handler(async ({ input, context }) =>
      rejectReceivedEstimate({
        estimateId: input.estimateId,
        receiverId: context.session.user.id,
      }),
    ),

  // ── Item Requests ───────────────────────────────────────────

  /** Create a new item request */
  createItemRequest: protectedProcedure
    .route({
      method: "POST",
      path: "/customer/item-requests",
      tags: ["Customer"],
      summary: "Create a new item request",
    })
    .input(
      z.object({
        itemName: z.string().min(2, "Item name must be at least 2 characters"),
        brand: z.string().optional(),
        category: z.string().optional(),
        quantity: z.number().min(1).default(1),
        description: z.string().optional(),
        image: z.string().optional(),
      }),
    )
    .handler(async ({ input, context }) => {
      const userId = context.session.user.id;
      const requestNumber = `REQ-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

      const [newRequest] = await db
        .insert(itemRequest)
        .values({
          requestNumber,
          customerId: userId,
          itemName: input.itemName,
          brand: input.brand || null,
          category: input.category || null,
          quantity: input.quantity,
          description: input.description || null,
          image: input.image || null,
          status: "pending",
        })
        .returning();

      return { success: true, request: newRequest };
    }),
};

// ════════════════════════════════════════════════════════════════
// OPEN ORDER ENDPOINTS
// ════════════════════════════════════════════════════════════════

type OpenOrderToReorder = Pick<
  typeof order.$inferSelect,
  "id" | "shopId" | "status" | "openOrderOutcome" | "cancelKind"
> & {
  items: Pick<
    typeof orderItem.$inferSelect,
    "id" | "productId" | "variantId" | "catalogVariantId"
  >[];
};

/**
 * What Reorder puts in the cart for each open order that can be ordered
 * again. A delivered one is bought from the same shop. One that no shop took
 * starts a new open order (client 2027-01-02), so a line that a chosen shop
 * had made its own goes back to the catalog's product.
 */
async function loadOpenOrderReorders(requests: OpenOrderToReorder[]) {
  // Refused, or cancelled by the shop after it had accepted.
  const isRejected = (request: OpenOrderToReorder) =>
    request.status === "cancelled" &&
    ["rejected", "cancel_order"].includes(request.cancelKind ?? "");
  const again = requests.filter(
    (request) =>
      request.status === "delivered" ||
      isRejected(request) ||
      (request.status === "cancelled" &&
        ["no_offers", "selection_expired"].includes(
          request.openOrderOutcome ?? "",
        )),
  );
  const catalogVariantIds = again
    .filter(isRejected)
    .flatMap((request) => request.items.map((item) => item.catalogVariantId))
    .filter((id): id is number => id !== null);
  const catalogRows = catalogVariantIds.length
    ? await db
        .select({
          catalogVariantId: productVariant.catalogVariantId,
          productId: productVariant.productId,
          variantId: productVariant.id,
        })
        .from(productVariant)
        .innerJoin(product, eq(product.id, productVariant.productId))
        .where(
          and(
            inArray(productVariant.catalogVariantId, catalogVariantIds),
            eq(product.creatorSource, "admin"),
            eq(product.status, "active"),
            eq(productVariant.isActive, true),
          ),
        )
    : [];
  const catalogLine = new Map(
    catalogRows.map((row) => [row.catalogVariantId, row]),
  );
  return new Map(
    again.map((request) => [
      request.id,
      {
        shopId: request.status === "delivered" ? request.shopId : null,
        lines: new Map(
          request.items.map((item) => {
            const line = isRejected(request)
              ? catalogLine.get(item.catalogVariantId)
              : item;
            return [
              item.id,
              {
                productId: line?.productId ?? item.productId,
                // Without a size the line is left out of the new cart.
                variantId: line?.variantId ?? null,
              },
            ];
          }),
        ),
      },
    ]),
  );
}

const openOrderEndpoints = {
  /** Preflight exact stock, then create one atomic request and its retailer offers. */
  placeOpenOrder: consumerProcedure
    .route({
      method: "POST",
      path: "/customer/open-orders",
      tags: ["Customer", "Open Order"],
      summary: "Place an atomic open order request",
    })
    .input(z.object({ shippingInfo: shippingInfoSchema }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const lat = Number.parseFloat(input.shippingInfo.lat ?? "");
      const lng = Number.parseFloat(input.shippingInfo.lng ?? "");
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Pin a valid delivery location before requesting offers.",
        });
      }

      const userCart = await db.query.cart.findFirst({
        where: eq(cart.userId, userId),
        with: {
          items: {
            orderBy: NEWEST_CART_LINE_FIRST,
            with: {
              product: true,
              variant: { with: { catalogVariant: true } },
            },
          },
        },
      });
      if (!userCart?.items.length) {
        throw new ORPCError("BAD_REQUEST", { message: "Your cart is empty." });
      }
      if (
        userCart.mode !== "open_order" ||
        userCart.directShopId ||
        userCart.items.some((item) => item.shopId)
      ) {
        throw new ORPCError("CONFLICT", {
          message:
            "This cart is not an open-order cart. Replace it before requesting offers.",
        });
      }

      const referencePricesByProduct = await getReferenceVariantPricesByProduct(
        userCart.items.flatMap((item) => (item.variant ? [item.variant] : [])),
      );

      let referenceSubtotal = 0;
      const requestedItems: CartItemForOpenOrder[] = userCart.items.map(
        (item) => {
          if (
            !item.variant ||
            !item.variant.catalogVariantId ||
            !item.variant.catalogVariant ||
            !isOpenOrderReferenceSelectionEligible({
              product: item.product,
              variant: item.variant,
            })
          ) {
            throw new ORPCError("BAD_REQUEST", {
              message: `${item.product.name} no longer has an orderable catalog variant.`,
            });
          }
          let referenceCylinderSale: ReturnType<
            typeof resolveRetailerCylinderSale
          >;
          try {
            referenceCylinderSale = resolveRetailerCylinderSale({
              newUnitPrice: getCanonicalReferenceVariantPrice(
                item.variant,
                referencePricesByProduct,
              ),
              exchangeEnabled: Boolean(item.variant.exchangeEnabled),
              exchangeCreditAmount: item.variant.exchangeCreditAmount ?? "0",
              requestedMode: item.cylinderSaleMode,
              quantity: item.quantity,
            });
          } catch (error) {
            throw new ORPCError("BAD_REQUEST", {
              message:
                error instanceof Error
                  ? `${item.product.name}: ${error.message}`
                  : `${item.product.name} has invalid reference pricing.`,
            });
          }
          const totalPrice = Number(referenceCylinderSale.lineTotal);
          referenceSubtotal += totalPrice;
          return {
            productId: item.productId,
            variantId: item.variant.id,
            catalogVariantId: item.variant.catalogVariantId,
            globalSkuSnapshot: item.variant.catalogVariant.globalSku,
            sourceSkuSnapshot: item.variant.sku,
            productName: item.product.name,
            productImage: item.product.image,
            productSize:
              item.variant.quantitySelectorLabel ?? item.product.size,
            quantity: item.quantity,
            unitPrice: referenceCylinderSale.effectiveUnitPrice,
            totalPrice: totalPrice.toFixed(2),
            cylinderSaleMode: item.cylinderSaleMode,
            newUnitPrice: referenceCylinderSale.newUnitPrice,
            exchangeCreditAmount: referenceCylinderSale.exchangeCreditAmount,
            expectedEmptyPackQty: referenceCylinderSale.expectedEmptyPackQty,
          };
        },
      );

      const areaFields = await computeOrderAreaFields(lat, lng);
      const { sellers, shopsInRange } = await findEligibleSellers(
        lat,
        lng,
        requestedItems,
      );
      if (sellers.length === 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: noRetailerMessage(shopsInRange),
        });
      }

      const now = new Date();
      const offerDeadline = new Date(
        now.getTime() + OFFER_WINDOW_SECONDS * 1000,
      );
      const selectionDeadline = new Date(
        offerDeadline.getTime() + SELECTION_WINDOW_SECONDS * 1000,
      );
      const result = await db
        .transaction(async (tx) => {
          await lockCustomerCart(tx, userId);
          await assertCustomerCartSnapshot(tx, userCart.id, userCart.items);

          const [request] = await tx
            .insert(order)
            .values({
              orderNumber: await nextOrderNumber(),
              userId,
              orderType: "b2c",
              isOpenOrder: true,
              status: "matching_shop",
              subtotal: referenceSubtotal.toFixed(2),
              shippingCost: "0",
              discount: "0",
              total: referenceSubtotal.toFixed(2),
              paymentStatus: "pending",
              paymentMethod: "cash_on_delivery",
              shippingName: input.shippingInfo.name,
              shippingPhone: input.shippingInfo.phone,
              shippingEmail: input.shippingInfo.email,
              shippingAddress: input.shippingInfo.address,
              shippingCity: input.shippingInfo.city,
              shippingArea: input.shippingInfo.area,
              shippingPostalCode: input.shippingInfo.postalCode,
              customerNote: input.shippingInfo.customerNote,
              broadcastExpiresAt: offerDeadline,
              selectionExpiresAt: selectionDeadline,
              consumerAreaId: areaFields.consumerAreaId ?? null,
              matchedAreaId: areaFields.matchedAreaId ?? null,
              locationLat: String(lat),
              locationLng: String(lng),
            })
            .returning();
          if (!request) throw new Error("Open order could not be created.");

          const insertedItems = await tx
            .insert(orderItem)
            .values(
              requestedItems.map((item) => ({
                orderId: request.id,
                productId: item.productId,
                variantId: item.variantId,
                catalogVariantId: item.catalogVariantId,
                globalSkuSnapshot: item.globalSkuSnapshot,
                sourceSkuSnapshot: item.sourceSkuSnapshot,
                productName: item.productName,
                productImage: item.productImage,
                productSize: item.productSize,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                totalPrice: item.totalPrice,
                cylinderSaleMode: item.cylinderSaleMode,
                newUnitPrice: item.newUnitPrice,
                exchangeCreditAmount: item.exchangeCreditAmount,
                expectedEmptyPackQty: item.expectedEmptyPackQty,
              })),
            )
            .returning();

          await createOffersForOrder(
            tx,
            request.id,
            sellers,
            insertedItems.map((item) => ({
              id: item.id,
              catalogVariantId: item.catalogVariantId!,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              cylinderSaleMode: item.cylinderSaleMode,
            })),
          );
          await tx.delete(cartItem).where(eq(cartItem.cartId, userCart.id));
          await tx
            .update(cart)
            .set({ mode: null, directShopId: null })
            .where(eq(cart.id, userCart.id));
          return request;
        });

      for (const seller of sellers) {
        context.realtime.emitToShop(seller.shopId, "open-order:new-request", {
          orderId: result.id,
          offerDeadline: offerDeadline.toISOString(),
        });
      }
      return {
        success: true,
        order: { id: result.id, orderNumber: result.orderNumber },
        offerDeadline: offerDeadline.toISOString(),
        selectionDeadline: selectionDeadline.toISOString(),
        eligibleRetailerCount: sellers.length,
      };
    }),

  /** List every Open Order separately from direct retailer orders. */
  getOpenOrderHistory: consumerProcedure
    .route({
      method: "GET",
      path: "/customer/open-orders",
      tags: ["Customer", "Open Order"],
      summary: "List the consumer's Open Order requests",
    })
    .handler(async ({ context }) => {
      const userId = context.session.user.id;
      // A consumer may have several requests live at once.
      const activeRequests = await db.query.order.findMany({
        where: and(
          eq(order.userId, userId),
          eq(order.isOpenOrder, true),
          inArray(order.status, ["matching_shop", "negotiating"]),
        ),
        columns: { id: true },
      });

      for (const activeRequest of activeRequests) {
        const transition = await reconcileOpenOrder(activeRequest.id);
        if (transition !== "unchanged") {
          const event =
            transition === "offer_window_closed"
              ? "open-order:offer-window-closed"
              : transition === "no_offers"
                ? "open-order:no-offers"
                : `open-order:${transition}`;
          context.realtime.emitToOrder(activeRequest.id, event, {
            orderId: activeRequest.id,
          });
        }
      }

      const requests = await db.query.order.findMany({
        where: and(eq(order.userId, userId), eq(order.isOpenOrder, true)),
        with: {
          items: { with: { variant: { columns: { productId: true } } } },
        },
        orderBy: [desc(order.createdAt)],
      });
      if (requests.length === 0) return { history: [] };

      const requestIds = requests.map((request) => request.id);
      const bids = await db
        .select({
          orderId: openOrderBid.subOrderId,
          submittedAt: openOrderBid.submittedAt,
          isWinner: openOrderBid.isWinner,
        })
        .from(openOrderBid)
        .where(inArray(openOrderBid.subOrderId, requestIds));
      const offerCountByOrder = new Map<number, number>();
      for (const bid of bids) {
        if (!bid.submittedAt && !bid.isWinner) continue;
        offerCountByOrder.set(
          bid.orderId,
          (offerCountByOrder.get(bid.orderId) ?? 0) + 1,
        );
      }

      const selectedShopIds = [
        ...new Set(
          requests
            .map((request) => request.shopId)
            .filter((shopId): shopId is string => !!shopId),
        ),
      ];
      const selectedShops =
        selectedShopIds.length > 0
          ? await db.query.user.findMany({
              where: inArray(user.id, selectedShopIds),
              columns: { id: true, shopName: true },
            })
          : [];
      const shopNameById = new Map(
        selectedShops.map((shop) => [
          shop.id,
          shop.shopName ?? "Selected retailer",
        ]),
      );

      const now = new Date();
      // An accepted request is an ordinary order from then on.
      const journeyByOrder = new Map(
        await Promise.all(
          requests
            .filter((request) => request.shopId)
            .map(
              async (request) =>
                [request.id, await loadConsumerOrderJourney(request)] as const,
            ),
        ),
      );
      const reorders = await loadOpenOrderReorders(
        requests.map((request) => ({
          ...request,
          items: request.items.map((item) => ({
            ...item,
            productId: item.variant?.productId ?? item.productId,
          })),
        })),
      );
      return {
        history: requests.map((request) => {
          const reorder = reorders.get(request.id);
          let requestStage:
            | "collecting_offers"
            | "selecting_offer"
            | "confirmed"
            | "cancelled"
            | "no_offers"
            | "expired";
          if (
            !["matching_shop", "negotiating", "cancelled"].includes(
              request.status,
            )
          ) {
            requestStage = "confirmed";
          } else if (request.status === "cancelled") {
            if (request.openOrderOutcome === "no_offers") {
              requestStage = "no_offers";
            } else if (request.openOrderOutcome === "selection_expired") {
              requestStage = "expired";
            } else {
              requestStage = "cancelled";
            }
          } else if (
            request.broadcastExpiresAt &&
            now < request.broadcastExpiresAt
          ) {
            requestStage = "collecting_offers";
          } else {
            requestStage = "selecting_offer";
          }

          return {
            orderId: request.id,
            orderNumber: request.orderNumber,
            requestStage,
            fulfillmentStatus: request.status,
            offerCount: offerCountByOrder.get(request.id) ?? 0,
            referenceSubtotal: Number(
              request.previousTotal ?? request.subtotal,
            ),
            finalTotal: request.shopId
              ? Number(request.confirmedTotal ?? request.total)
              : null,
            shopId: request.shopId,
            canReorder: reorder !== undefined,
            /** Null starts a new open order. */
            reorderShopId: reorder?.shopId ?? null,
            selectedRetailer: request.shopId
              ? (shopNameById.get(request.shopId) ?? "Selected retailer")
              : null,
            offerDeadline: request.broadcastExpiresAt?.toISOString() ?? null,
            selectionDeadline:
              request.selectionExpiresAt?.toISOString() ?? null,
            createdAt: request.createdAt.toISOString(),
            updatedAt: request.updatedAt.toISOString(),
            cancelledAt: request.cancelledAt?.toISOString() ?? null,
            cancelKind: request.cancelKind,
            journey: journeyByOrder.get(request.id) ?? null,
            items: request.items.map((item) => ({
              id: item.id,
              // An accepted offer moved the line to the retailer's own size,
              // so its product is the retailer's too: what Reorder buys.
              productId: item.variant?.productId ?? item.productId,
              variantId: item.variantId,
              ...reorder?.lines.get(item.id),
              productName: item.productName,
              productImage: item.productImage,
              productSize: item.productSize,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              totalPrice: item.totalPrice,
              newUnitPrice: item.newUnitPrice,
              exchangeCreditAmount: item.exchangeCreditAmount,
              cylinderSaleMode: item.cylinderSaleMode,
              expectedEmptyPackQty: item.expectedEmptyPackQty,
            })),
          };
        }),
      };
    }),

  /** Polling-safe status; offers show as they come in (client 2027-01-02). */
  getOpenOrderStatus: consumerProcedure
    .route({
      method: "GET",
      path: "/customer/open-orders/{orderId}/status",
      tags: ["Customer", "Open Order"],
      summary: "Get an open order request and its offers",
    })
    .input(z.object({ orderId: z.number() }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const owned = await db.query.order.findFirst({
        where: and(
          eq(order.id, input.orderId),
          eq(order.userId, userId),
          eq(order.isOpenOrder, true),
        ),
        columns: { id: true },
      });
      if (!owned)
        throw new ORPCError("NOT_FOUND", { message: "Open order not found." });

      const transition = await reconcileOpenOrder(input.orderId);
      if (transition !== "unchanged") {
        const event =
          transition === "offer_window_closed"
            ? "open-order:offer-window-closed"
            : transition === "no_offers"
              ? "open-order:no-offers"
              : `open-order:${transition}`;
        context.realtime.emitToOrder(input.orderId, event, {
          orderId: input.orderId,
        });
      }
      const request = await db.query.order.findFirst({
        where: eq(order.id, input.orderId),
        with: { items: true },
      });
      if (!request)
        throw new ORPCError("NOT_FOUND", { message: "Open order not found." });

      const rawOffers = await db
        .select({
          id: openOrderBid.id,
          shopId: openOrderBid.shopId,
          shopName: user.shopName,
          status: openOrderBid.status,
          distanceKm: openOrderBid.distanceKm,
          itemSubtotal: openOrderBid.itemSubtotal,
          discountType: openOrderBid.discountType,
          discountValue: openOrderBid.discountValue,
          discountAmount: openOrderBid.discountAmount,
          deliveryCharge: openOrderBid.deliveryCharge,
          otherCharge: openOrderBid.otherCharge,
          finalTotal: openOrderBid.totalBid,
          priceFrozenAt: openOrderBid.priceFrozenAt,
          isWinner: openOrderBid.isWinner,
          submittedAt: openOrderBid.submittedAt,
        })
        .from(openOrderBid)
        .leftJoin(user, eq(user.id, openOrderBid.shopId))
        .where(eq(openOrderBid.subOrderId, request.id));
      const isAccepted = isOpenOrderFulfillmentStatus(request.status);
      const submitted = rawOffers.filter(
        (offer) =>
          offer.status === "submitted" ||
          offer.isWinner ||
          // Not the shops that never sent an offer.
          (isAccepted && offer.status === "lost" && !!offer.submittedAt) ||
          (offer.status === "expired" && !!offer.priceFrozenAt),
      );

      const bidItems =
        submitted.length > 0
          ? await db
              .select({
                bidId: openOrderBidItem.bidId,
                orderItemId: openOrderBidItem.orderItemId,
                platformPrice: openOrderBidItem.platformPrice,
                sellerPrice: openOrderBidItem.sellerPrice,
                sellerNewPrice: openOrderBidItem.sellerNewPrice,
                exchangeCreditAmount: openOrderBidItem.exchangeCreditAmount,
              })
              .from(openOrderBidItem)
              .where(
                inArray(
                  openOrderBidItem.bidId,
                  submitted.map((offer) => offer.id),
                ),
              )
          : [];
      const offers = sortComparableOffers(
            submitted.map((offer) => ({
              offerId: offer.id,
              shopName: offer.shopName ?? "Retailer",
              distanceKm: Number(offer.distanceKm ?? 0),
              itemSubtotal: Number(offer.itemSubtotal ?? 0),
              discountType: offer.discountType,
              discountValue: Number(offer.discountValue ?? 0),
              discountAmount: Number(offer.discountAmount ?? 0),
              deliveryCharge: Number(offer.deliveryCharge ?? 0),
              otherCharge: Number(offer.otherCharge),
              finalTotal: Number(offer.finalTotal ?? 0),
              priceFrozenAt: offer.priceFrozenAt?.toISOString() ?? null,
              isWinner: offer.isWinner,
              items: bidItems
                .filter((item) => item.bidId === offer.id)
                .map((item) => ({
                  orderItemId: item.orderItemId,
                  referencePrice: Number(item.platformPrice),
                  retailerPrice: Number(item.sellerPrice),
                  retailerNewPrice: Number(
                    item.sellerNewPrice ?? item.sellerPrice,
                  ),
                  exchangeCreditAmount: Number(item.exchangeCreditAmount ?? 0),
                })),
            })),
          ).map((offer, index) => ({ ...offer, isLowestTotal: index === 0 }));
      const referencePriceByOrderItem = new Map(
        bidItems.map((item) => [item.orderItemId, Number(item.platformPrice)]),
      );

      const now = new Date();
      let stage: ReturnType<typeof getOpenOrderStage>;
      if (request.status === "cancelled") {
        if (request.openOrderOutcome === "no_offers") stage = "no_offers";
        else if (request.openOrderOutcome === "selection_expired") {
          stage = "expired";
        } else stage = "cancelled";
      } else {
        stage = getOpenOrderStage({
          status: request.status,
          offerDeadline: request.broadcastExpiresAt ?? new Date(0),
          selectionDeadline: request.selectionExpiresAt ?? new Date(0),
          offerCount: submitted.length,
          now,
        });
      }
      // Null until the buyer accepts a shop's offer.
      const journey = request.shopId
        ? await loadConsumerOrderJourney(request)
        : null;
      const reorder = (await loadOpenOrderReorders([request])).get(request.id);
      const [paymentReference, canPay] = await Promise.all([
        buyerPaymentReference(request.id),
        canPayOpenOrder(request),
      ]);

      return {
        orderId: request.id,
        orderNumber: request.orderNumber,
        /** The same data the normal order page shows. */
        order: request,
        stage,
        offerDeadline: request.broadcastExpiresAt?.toISOString() ?? null,
        selectionDeadline: request.selectionExpiresAt?.toISOString() ?? null,
        offerCount: submitted.length,
        offers,
        items: request.items.map((item) => ({
          id: item.id,
          productName: item.productName,
          productImage: item.productImage,
          productSize: item.productSize,
          quantity: item.quantity,
          cylinderSaleMode: item.cylinderSaleMode,
          newUnitPrice: Number(item.newUnitPrice),
          exchangeCreditAmount: Number(item.exchangeCreditAmount),
          expectedEmptyPackQty: item.expectedEmptyPackQty,
          referenceUnitPrice:
            referencePriceByOrderItem.get(item.id) ?? Number(item.unitPrice),
          referenceTotal:
            (referencePriceByOrderItem.get(item.id) ?? Number(item.unitPrice)) *
            item.quantity,
        })),
        referenceSubtotal: Number(request.previousTotal ?? request.subtotal),
        paymentReference,
        /** The shop accepted the order and nothing has been paid yet. */
        canPay,
        finalRetailer: isAccepted
          ? (offers.find((offer) => offer.isWinner)?.shopName ?? null)
          : null,
        journey,
        /** Null while the order cannot be ordered again. */
        reorder: reorder
          ? {
              shopId: reorder.shopId,
              items: request.items.map((item) => ({
                ...item,
                ...reorder.lines.get(item.id),
              })),
            }
          : null,
      };
    }),

  acceptOpenOrderOffer: consumerProcedure
    .route({
      method: "POST",
      path: "/customer/open-orders/{orderId}/accept",
      tags: ["Customer", "Open Order"],
      summary: "Choose one retailer offer",
    })
    .input(
      z.object({
        orderId: z.number(),
        offerId: z.number(),
        /** The total on the buyer's screen; refused when it has changed. */
        expectedTotal: z.number().nonnegative().optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      try {
        const accepted = await acceptOpenOrderOffer({
          userId: context.session.user.id,
          orderId: input.orderId,
          bidId: input.offerId,
          expectedTotal: input.expectedTotal,
        });
        context.realtime.emitToOrder(input.orderId, "open-order:accepted", {
          orderId: input.orderId,
          shopId: accepted.winningOffer.shopId,
        });
        context.realtime.emitToShop(
          accepted.winningOffer.shopId,
          "open-order:accepted",
          { orderId: input.orderId },
        );
        for (const shopId of accepted.losingShopIds) {
          context.realtime.emitToShop(shopId, "open-order:not-selected", {
            orderId: input.orderId,
          });
        }
        return { success: true, orderId: input.orderId };
      } catch (error) {
        throw new ORPCError("CONFLICT", {
          message:
            error instanceof Error
              ? error.message
              : "Offer could not be accepted.",
        });
      }
    }),

  /** Pay an open order, once the chosen shop has accepted it. */
  payOpenOrder: consumerProcedure
    .route({
      method: "POST",
      path: "/customer/open-orders/{orderId}/pay",
      tags: ["Customer", "Open Order"],
      summary: "Send the payment of an accepted open order",
    })
    .input(
      z.object({
        orderId: z.number().int().positive(),
        paymentMethod: z.enum(["cash", "bank_transfer", "card"]),
        paymentReference: checkoutPaymentReferenceSchema,
      }),
    )
    .handler(async ({ context, input }) => {
      try {
        await payOpenOrder({ ...input, userId: context.session.user.id });
        return { success: true };
      } catch (error) {
        throw new ORPCError("CONFLICT", {
          message:
            error instanceof Error
              ? error.message
              : "The payment could not be saved.",
        });
      }
    }),

  cancelOpenOrder: consumerProcedure
    .route({
      method: "POST",
      path: "/customer/open-orders/{orderId}/cancel",
      tags: ["Customer", "Open Order"],
      summary: "Cancel an active open order request",
    })
    .input(z.object({ orderId: z.number() }))
    .handler(async ({ context, input }) => {
      try {
        const cancelled = await cancelOpenOrder(
          context.session.user.id,
          input.orderId,
        );
        context.realtime.emitToOrder(input.orderId, "open-order:cancelled", {
          orderId: input.orderId,
        });
        const shops = await db
          .select({ shopId: openOrderBid.shopId })
          .from(openOrderBid)
          .where(eq(openOrderBid.subOrderId, input.orderId));
        for (const shop of shops) {
          context.realtime.emitToShop(shop.shopId, "open-order:cancelled", {
            orderId: input.orderId,
          });
        }
        return { success: true, orderNumber: cancelled.orderNumber };
      } catch (error) {
        throw new ORPCError("CONFLICT", {
          message:
            error instanceof Error
              ? error.message
              : "Open order could not be cancelled.",
        });
      }
    }),
};

// ════════════════════════════════════════════════════════════════
// Export combined customer router
// ════════════════════════════════════════════════════════════════

/** The admin's own order on the home page; categories without a number last. */
const homeCategoryOrder = [
  asc(sql`${category.displayOrder} = 0`),
  asc(category.displayOrder),
  asc(category.id),
];

export const customerRouter = {
  ...queries,
  ...mutations,
  ...openOrderEndpoints,
};
