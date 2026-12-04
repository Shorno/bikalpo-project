import { db } from "@bikalpo-project/db";
import {
  inventory,
  order,
  orderItem,
  product,
  user,
  warehousePosSale,
  warehousePosSaleItem,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { ownerPriceService } from "../../services/owner-prices";
import {
  loadAdminCatalogProductDetail,
  loadCatalogProductDetail,
  withoutPrices,
} from "./catalog-product-detail";
import {
  ownerProductCondition,
  type ProductListOwner,
} from "./owner-product-list";
import { loadSoldQuantities } from "./realtime-stock";

/**
 * A seller's own product page, opened from their product list (client,
 * 2026-12): the same catalog content the Product Catalog shows, plus the
 * seller's Pricing, Variant Stock and History. Catalog content comes from the
 * admin brand product with the same Product ID, without admin's prices; a
 * product admin never listed shows its own record.
 */

const round = (value: number) => Math.round(value * 100) / 100;

export async function getOwnerProductDetail(
  owner: ProductListOwner,
  productId: number,
) {
  const [own] = await db
    .select({
      id: product.id,
      catalogCode: product.catalogCode,
      brandId: product.brandId,
      coreProductId: product.coreProductId,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
      createdByName: user.name,
    })
    .from(product)
    .leftJoin(user, eq(product.createdById, user.id))
    .where(and(eq(product.id, productId), ownerProductCondition(owner)));
  if (!own) return null;

  const [adminProduct] = own.catalogCode
    ? await db
        .select({ id: product.id })
        .from(product)
        .where(
          and(
            eq(product.catalogCode, own.catalogCode),
            eq(product.creatorSource, "admin"),
          ),
        )
        .limit(1)
    : [];
  const detail = adminProduct
    ? await loadAdminCatalogProductDetail(adminProduct.id)
    : await loadCatalogProductDetail(eq(product.id, own.id));
  if (!detail) return null;

  const prices = await ownerPriceService.listOwnerProductPrices(
    owner.ownerType,
    owner.ownerId,
    own.id,
  );
  const variantIds = [...new Set(prices.map((row) => row.variantId))];
  const [stockRows, sold, sales] = await Promise.all([
    variantIds.length
      ? db
          .select({
            variantId: inventory.variantId,
            availableQty: inventory.availableQty,
          })
          .from(inventory)
          .where(
            and(
              eq(inventory.ownerType, owner.ownerType),
              eq(inventory.ownerId, owner.ownerId),
              inArray(inventory.variantId, variantIds),
            ),
          )
      : [],
    loadSoldQuantities(owner, variantIds, new Date(0)),
    countSales(owner, own.id),
  ]);
  const available = new Map(
    stockRows.map((row) => [row.variantId, Number(row.availableQty) || 0]),
  );

  const pricing = prices.map((row) => ({
    variantId: row.variantId,
    variant: row.variantValue,
    exchangePrice: row.exchangePrice,
    salePrice: row.consumerPrice,
    purchasePrice: row.purchasePrice,
  }));
  const stock = prices.map((row) => {
    const quantity = available.get(row.variantId) ?? 0;
    return {
      variantId: row.variantId,
      variant: row.variantValue,
      stockQty: quantity,
      // Valued at the selling price, as the product list's Value is.
      stockValue: round(quantity * (Number(row.consumerPrice) || 0)),
      soldQty: sold.get(row.variantId) ?? 0,
    };
  });

  return {
    product: withoutPrices(detail),
    ownProductId: own.id,
    brandId: own.brandId,
    coreProductId: own.coreProductId,
    isCylinderPricing: prices.some((row) => row.isCylinderPricing),
    pricing,
    stock,
    history: {
      createdAt: own.createdAt,
      createdByName: own.createdByName,
      updatedAt: own.updatedAt,
      soldQty: round(stock.reduce((sum, row) => sum + row.soldQty, 0)),
      orderCount: sales.orders,
      counterSaleCount: sales.counter,
    },
  };
}

export type OwnerProductDetail = NonNullable<
  Awaited<ReturnType<typeof getOwnerProductDetail>>
>;

/** Online orders and counter sales of this product by the owner. */
async function countSales(owner: ProductListOwner, productId: number) {
  const orderOwner =
    owner.ownerType === "warehouse" ? order.warehouseId : order.shopId;
  const posOwner =
    owner.ownerType === "warehouse"
      ? warehousePosSale.warehouseId
      : warehousePosSale.shopId;
  const [[orders], [counter]] = await Promise.all([
    db
      .select({ count: sql<number>`count(distinct ${order.id})::int` })
      .from(orderItem)
      .innerJoin(order, eq(orderItem.orderId, order.id))
      .where(
        and(
          eq(orderOwner, owner.ownerId),
          eq(orderItem.productId, productId),
          notInArray(order.status, ["cancelled", "returned"]),
        ),
      ),
    db
      .select({
        count: sql<number>`count(distinct ${warehousePosSale.id})::int`,
      })
      .from(warehousePosSaleItem)
      .innerJoin(
        warehousePosSale,
        eq(warehousePosSaleItem.saleId, warehousePosSale.id),
      )
      .where(
        and(
          eq(posOwner, owner.ownerId),
          eq(warehousePosSaleItem.productId, productId),
          eq(warehousePosSale.status, "completed"),
        ),
      ),
  ]);
  return {
    orders: Number(orders?.count ?? 0),
    counter: Number(counter?.count ?? 0),
  };
}
