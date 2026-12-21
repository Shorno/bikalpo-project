import { db } from "@bikalpo-project/db";
import {
  checkoutPromotion,
  checkoutSetting,
  productVariant,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { checkoutPaymentReferenceSchema } from "./checkout-payment";
import { getProductDeliveryCost } from "./product-delivery-cost";
import {
  type AppliedRetailerOffer,
  evaluateRetailerOffer,
} from "./retailer-offer-engine";
import {
  buildCheckoutQuote,
  type CheckoutPromotionRecord,
  type CheckoutQuoteLine,
  normalizePromotionCode,
} from "./checkout-quote";

export const wholesaleCheckoutSelectionSchema = z.object({
  deliveryMode: z.enum(["self_pickup", "courier"]).default("courier"),
  paymentPlan: z.enum(["pay_now", "partial", "pay_later"]).default("pay_later"),
  partialAmount: z.coerce.number().positive().optional(),
  promotionCode: z.string().trim().max(40).optional(),
});

export const wholesaleCheckoutSubmissionSchema =
  wholesaleCheckoutSelectionSchema.extend({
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

export async function getSellerCheckoutConfiguration(ownerId: string) {
  const setting = await db.query.checkoutSetting.findFirst({
    where: eq(checkoutSetting.ownerId, ownerId),
  });
  return {
    allowSelfPickup: setting?.allowSelfPickup ?? true,
    allowCourier: setting?.allowCourier ?? true,
    defaultShippingFee: Number(setting?.defaultShippingFee ?? 0),
    taxPercentage: Number(setting?.taxPercentage ?? 0),
    wholesaleCreditDays: setting?.wholesaleCreditDays ?? 0,
  };
}

export async function getSellerCheckoutPromotion(input: {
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
    throw new Error("Promotion code was not found for this supplier");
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

/**
 * The wholesaler's best running offer for a store cart (client 2026-12-20,
 * item 16). Lines are keyed by storefrontQuoteLineKey, so the variant is
 * read from the key; older keys without a variant get no offer. The buyer
 * is matched as the wholesaler's Customers page keys online buyers.
 */
async function wholesaleCartOffer(input: {
  sellerId: string;
  lines: CheckoutQuoteLine[];
  buyerUserId?: string | null;
}): Promise<AppliedRetailerOffer | null> {
  const keyed = input.lines
    .map((line) => ({ line, variantId: Number(line.key.split(":")[0]) }))
    .filter(({ variantId }) => Number.isInteger(variantId) && variantId > 0);
  if (keyed.length === 0) return null;
  const variants = await db
    .select({ id: productVariant.id, productId: productVariant.productId })
    .from(productVariant)
    .where(
      inArray(
        productVariant.id,
        keyed.map(({ variantId }) => variantId),
      ),
    );
  const productOf = new Map(variants.map((row) => [row.id, row.productId]));
  return evaluateRetailerOffer({
    shopId: input.sellerId,
    ownerKind: "warehouse",
    customerKey: input.buyerUserId ? `user:${input.buyerUserId}` : null,
    lines: keyed
      .filter(({ variantId }) => productOf.has(variantId))
      .map(({ line, variantId }) => ({
        variantId,
        productId: productOf.get(variantId)!,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        lineTotal: line.quantity * line.unitPrice,
      })),
  });
}

export async function buildWholesaleCheckoutQuote(input: {
  sellerId: string;
  lines: CheckoutQuoteLine[];
  selection: z.infer<typeof wholesaleCheckoutSelectionSchema>;
  /** The signed-in buyer, for offers aimed at chosen customers. */
  buyerUserId?: string | null;
}) {
  const [configuration, promotion, appliedOffer, productDelivery] =
    await Promise.all([
      getSellerCheckoutConfiguration(input.sellerId),
      getSellerCheckoutPromotion({
        sellerId: input.sellerId,
        code: input.selection.promotionCode,
      }),
      wholesaleCartOffer(input),
      // Delivery costs what the products say (client 2026-12-21, item 15).
      getProductDeliveryCost(
        input.lines.map((line) => ({
          variantId: Number(line.key.split(":")[0]),
          quantity: line.quantity,
        })),
      ),
    ]);
  // The offer's discount rides on the cart's largest line as a product
  // discount, so the quote's totals, its version and the order's
  // productDiscount all carry it.
  const lines = input.lines.map((line) => ({ ...line }));
  if (appliedOffer && lines.length > 0) {
    const largest = lines.reduce((best, line) =>
      line.quantity * line.unitPrice > best.quantity * best.unitPrice
        ? line
        : best,
    );
    largest.productDiscount =
      (largest.productDiscount ?? 0) + appliedOffer.discountAmount;
  }

  if (
    (input.selection.deliveryMode === "self_pickup" &&
      !configuration.allowSelfPickup) ||
    (input.selection.deliveryMode === "courier" && !configuration.allowCourier)
  ) {
    throw new Error("The selected delivery method is not available");
  }

  const quote = buildCheckoutQuote({
    audience: "wholesale",
    sellerId: input.sellerId,
    lines,
    deliveryMode: input.selection.deliveryMode,
    paymentPlan: input.selection.paymentPlan,
    partialAmount: input.selection.partialAmount,
    deliveryFee: productDelivery,
    // The seller's flat fee only when no product carries its own cost.
    shippingFee: productDelivery > 0 ? 0 : configuration.defaultShippingFee,
    taxPercentage: configuration.taxPercentage,
    promotion,
  });

  return { quote, configuration, promotion, appliedOffer };
}

/**
 * A store checkout line's key: its variant and New or Exchange. The store's
 * quote and the placed order build the same key, so the totals the buyer
 * saw are the totals the order is checked against (checkout bug, 2026-12-17
 * meeting: Exchange orders always failed with "Checkout totals changed").
 */
export function storefrontQuoteLineKey(
  variantId: number,
  cylinderSaleMode?: "new" | "exchange" | null,
) {
  return `${variantId}:${cylinderSaleMode === "exchange" ? "exchange" : "new"}`;
}

/**
 * Prices the store's cart lines as placing the order does: an Exchange
 * cylinder costs the store price less the variant's exchange credit. Lines
 * without a variant (older pages) pass through unchanged.
 */
export async function resolveStorefrontQuoteLines(
  lines: {
    key: string;
    quantity: number;
    unitPrice: number;
    variantId?: number;
    cylinderSaleMode?: "new" | "exchange";
  }[],
) {
  const exchangeIds = [
    ...new Set(
      lines
        .filter(
          (line) =>
            line.variantId != null && line.cylinderSaleMode === "exchange",
        )
        .map((line) => line.variantId!),
    ),
  ];
  const credits = new Map<number, number>();
  if (exchangeIds.length > 0) {
    const rows = await db
      .select({
        id: productVariant.id,
        credit: productVariant.exchangeCreditAmount,
      })
      .from(productVariant)
      .where(inArray(productVariant.id, exchangeIds));
    for (const row of rows) credits.set(row.id, Number(row.credit ?? 0));
  }
  return lines.map((line) => {
    if (line.variantId == null) {
      return {
        key: line.key,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
      };
    }
    const credit =
      line.cylinderSaleMode === "exchange"
        ? (credits.get(line.variantId) ?? 0)
        : 0;
    return {
      key: storefrontQuoteLineKey(line.variantId, line.cylinderSaleMode),
      quantity: line.quantity,
      unitPrice: Number(Math.max(0, line.unitPrice - credit).toFixed(2)),
    };
  });
}

export function getWholesalePaymentDueAt(input: {
  paymentPlan: "pay_now" | "partial" | "pay_later";
  creditDays: number;
  now?: Date;
}) {
  if (input.paymentPlan !== "pay_later" || input.creditDays <= 0) return null;
  const dueAt = new Date(input.now ?? new Date());
  dueAt.setDate(dueAt.getDate() + input.creditDays);
  return dueAt;
}
