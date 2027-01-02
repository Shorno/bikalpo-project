import { db } from "@bikalpo-project/db";
import {
  inventory,
  product,
  productVariant,
  sellerApplication,
  user,
  warehouseApplication,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { isOpenOrderReferenceSelectionEligible } from "../routers/helpers/reference-product-catalog";
import { isRetailerInventorySource } from "./open-order-domain";
import {
  matchSellerLines,
  type SellerCartLine,
  type SellerStockRow,
  sellerIdFromInput,
} from "./seller-cart-match";

/**
 * The approved retailer behind a Seller ID. A store without an application
 * number shows its store name in links instead, so that works too.
 */
export async function findSeller(input: string) {
  const sellerId = sellerIdFromInput(input);
  if (!sellerId) return null;
  const [applications, warehouses] = await Promise.all([
    db
      .select({ userId: sellerApplication.userId })
      .from(sellerApplication)
      .where(
        and(
          isNotNull(sellerApplication.userId),
          sql`upper(${sellerApplication.applicationNumber}) = ${sellerId.toUpperCase()}`,
        ),
      ),
    db
      .select({ userId: warehouseApplication.userId })
      .from(warehouseApplication)
      .where(
        and(
          isNotNull(warehouseApplication.userId),
          sql`upper(${warehouseApplication.applicationNumber}) = ${sellerId.toUpperCase()}`,
        ),
      ),
  ]);
  const userIds = [...applications, ...warehouses].flatMap((row) =>
    row.userId ? [row.userId] : [],
  );
  const [seller] = await db
    .select({
      id: user.id,
      name: user.name,
      shopName: user.shopName,
      slug: user.shopSlug,
    })
    .from(user)
    .where(
      and(
        eq(user.role, "shop_owner"),
        eq(user.sellerStatus, "approved"),
        or(eq(user.banned, false), sql`${user.banned} is null`),
        or(
          userIds.length > 0 ? inArray(user.id, userIds) : undefined,
          eq(user.id, sellerId),
          sql`lower(${user.shopSlug}) = ${sellerId.toLowerCase()}`,
        ),
      ),
    )
    .limit(1);
  return seller
    ? { id: seller.id, name: seller.shopName || seller.name, slug: seller.slug }
    : null;
}

/** Which cart lines the seller has in stock, and as which of its products. */
export async function checkSellerCart(
  sellerId: string,
  lines: SellerCartLine[],
) {
  if (lines.length === 0) return [];
  const asked = await db
    .select({
      variantId: productVariant.id,
      catalogVariantId: productVariant.catalogVariantId,
    })
    .from(productVariant)
    .where(
      inArray(productVariant.id, [
        ...new Set(lines.map((line) => line.variantId)),
      ]),
    );
  const catalogByVariant = new Map(
    asked.map((row) => [row.variantId, row.catalogVariantId]),
  );
  const catalogIds = [
    ...new Set(
      asked.flatMap((row) =>
        row.catalogVariantId == null ? [] : [row.catalogVariantId],
      ),
    ),
  ];
  const now = new Date();
  const [stock, references] =
    catalogIds.length === 0
      ? [[], []]
      : await Promise.all([
          db
            .select({
              ownerId: inventory.ownerId,
              ownerType: inventory.ownerType,
              availableQty: inventory.availableQty,
              retailPrice: inventory.retailPrice,
              variant: productVariant,
              product,
            })
            .from(inventory)
            .innerJoin(productVariant, eq(productVariant.id, inventory.variantId))
            .innerJoin(product, eq(product.id, productVariant.productId))
            .where(
              and(
                eq(inventory.ownerType, "shop"),
                eq(inventory.ownerId, sellerId),
                inArray(productVariant.catalogVariantId, catalogIds),
              ),
            ),
          db.query.productVariant.findMany({
            where: inArray(productVariant.catalogVariantId, catalogIds),
            with: { catalogVariant: true, product: true },
          }),
        ]);

  // The same rules the cart uses for a product it can be ordered from.
  const rows: SellerStockRow[] = stock
    .filter(
      (row) =>
        isRetailerInventorySource({
          inventoryOwnerId: row.ownerId,
          inventoryOwnerType: row.ownerType,
          productCreatorSource: row.product.creatorSource,
          productOwnerId: row.product.createdById,
          productStatus: row.product.status,
          retailerId: sellerId,
          variantActive: row.variant.isActive,
          variantType: row.variant.variantType,
        }) &&
        row.product.visibility === "public" &&
        (!row.product.scheduledAt || row.product.scheduledAt <= now) &&
        Number(row.retailPrice) > 0,
    )
    .map((row) => ({
      productId: row.product.id,
      variantId: row.variant.id,
      catalogVariantId: row.variant.catalogVariantId!,
      availableQty: Number(row.availableQty),
      exchangeEnabled: Boolean(row.variant.exchangeEnabled),
    }));

  const openProducts = new Map(
    references
      .filter((row) =>
        isOpenOrderReferenceSelectionEligible({
          product: row.product,
          variant: row,
          now,
        }),
      )
      .map((row) => [
        row.catalogVariantId,
        { productId: row.productId, variantId: row.id },
      ]),
  );
  return matchSellerLines(lines, catalogByVariant, rows).map((line) => ({
    ...line,
    /** The same product for an open order, when the seller is taken off. */
    openProduct:
      openProducts.get(catalogByVariant.get(line.variantId) ?? null) ?? null,
  }));
}
