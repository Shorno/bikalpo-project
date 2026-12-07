import { db } from "@bikalpo-project/db";
import {
  inventory,
  inventoryMovement,
  order,
  orderItem,
  product,
  stockEntry,
  user,
  warehousePosSale,
  warehousePosSaleItem,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, max, notInArray, sql } from "drizzle-orm";
import { ownerPriceService } from "../../services/owner-prices";
import {
  loadAdminCatalogProductDetail,
  loadCatalogProductDetail,
  withoutPrices,
} from "./catalog-product-detail";
import { kpiMonths } from "./owner-product-kpis";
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
  const [monthStart] = kpiMonths(new Date(), 1);
  const [stockRows, sold, soldThisMonth, sales, stockAddedAt] =
    await Promise.all([
      variantIds.length
        ? db
            .select({
              variantId: inventory.variantId,
              availableQty: inventory.availableQty,
              priceUpdatedAt: inventory.priceUpdatedAt,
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
      loadSoldQuantities(owner, variantIds, monthStart!.start),
      countSales(owner, own.id),
      lastStockAddedAt(owner, variantIds),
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
      soldThisMonthQty: soldThisMonth.get(row.variantId) ?? 0,
    };
  });
  const priceChangedAt = latest(stockRows.map((row) => row.priceUpdatedAt));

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
      /** Last change to this owner's selling or exchange price; null if never. */
      priceChangedAt,
      /** Last time stock came in (purchase or stock added); null if never. */
      stockAddedAt,
      updatedAt: own.updatedAt,
      soldQty: round(stock.reduce((sum, row) => sum + row.soldQty, 0)),
      orderCount: sales.orders,
      counterSaleCount: sales.counter,
      /** Taka from orders and counter sales of this product. */
      salesAmount: sales.amount,
    },
  };
}

export type OwnerProductDetail = NonNullable<
  Awaited<ReturnType<typeof getOwnerProductDetail>>
>;

function latest(values: (Date | null | undefined)[]) {
  let found: Date | null = null;
  for (const value of values) {
    if (value && (!found || value > found)) found = value;
  }
  return found;
}

/** When stock of these variants last came in: purchases, Add Stock, adjustments. */
async function lastStockAddedAt(owner: ProductListOwner, variantIds: number[]) {
  if (variantIds.length === 0) return null;
  const [[movement], [entry]] = await Promise.all([
    db
      .select({ at: max(inventoryMovement.occurredAt) })
      .from(inventoryMovement)
      .where(
        and(
          eq(inventoryMovement.ownerType, owner.ownerType),
          eq(inventoryMovement.ownerId, owner.ownerId),
          inArray(inventoryMovement.variantId, variantIds),
          eq(inventoryMovement.direction, "in"),
          inArray(inventoryMovement.reason, [
            "purchase_receipt",
            "manual_adjustment",
          ]),
        ),
      ),
    owner.ownerType === "warehouse"
      ? db
          .select({ at: max(stockEntry.createdAt) })
          .from(stockEntry)
          .where(
            and(
              eq(stockEntry.warehouseId, owner.ownerId),
              inArray(stockEntry.variantId, variantIds),
              sql`${stockEntry.inventoryDelta} > 0`,
            ),
          )
      : Promise.resolve([{ at: null }]),
  ]);
  return latest([movement?.at, entry?.at]);
}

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
      .select({
        count: sql<number>`count(distinct ${order.id})::int`,
        amount: sql<string | null>`sum(${orderItem.totalPrice})`,
      })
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
        amount: sql<string | null>`sum(${warehousePosSaleItem.lineTotal})`,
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
    amount: round(Number(orders?.amount ?? 0) + Number(counter?.amount ?? 0)),
  };
}
