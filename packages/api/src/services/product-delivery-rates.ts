import type { db } from "@bikalpo-project/db";
import { product, productVariant } from "@bikalpo-project/db/schema";
import { eq, inArray } from "drizzle-orm";
import {
  type DeliveryCostLine,
  deliveryFeeForApproved,
} from "./product-delivery-cost-rule";

/** The database or a transaction; passed in so tests need no connection. */
type Executor = Pick<typeof db, "select">;

export type ProductDeliveryRate = Omit<DeliveryCostLine, "quantity">;

/** What delivering each variant costs, as its product says. */
export async function getProductDeliveryRates(
  ids: Array<number | null>,
  executor: Executor,
): Promise<Map<number, ProductDeliveryRate>> {
  const variantIds = [...new Set(ids)].filter(
    (id): id is number => id !== null && Number.isInteger(id) && id > 0,
  );
  if (variantIds.length === 0) return new Map();
  const rows = await executor
    .select({
      variantId: productVariant.id,
      weightKg: productVariant.weightKg,
      cost: product.defaultDeliveryCost,
      method: product.deliveryCostMethod,
      unit: product.deliveryCostUnit,
    })
    .from(productVariant)
    .innerJoin(product, eq(product.id, productVariant.productId))
    .where(inArray(productVariant.id, variantIds));
  return new Map(
    rows.map((row) => [
      row.variantId,
      {
        cost: row.cost == null ? null : Number(row.cost),
        method: row.method,
        unit: row.unit,
        weightKg: Number(row.weightKg ?? 0),
      },
    ]),
  );
}

/**
 * The order's delivery charge for the approved quantities, when the seller
 * accepted without sending charges of their own.
 */
export async function withApprovedDelivery<
  T extends { deliveryFee: string; shippingCost: string },
>(
  orderData: T,
  lines: Array<{
    variantId: number | null;
    quantity: number;
    approvedQty: number;
  }>,
  executor: Executor,
): Promise<T> {
  const before = Number(orderData.deliveryFee);
  if (
    !(before > 0) ||
    lines.every((line) => line.approvedQty === line.quantity)
  ) {
    return orderData;
  }
  const rates = await getProductDeliveryRates(
    lines.map((line) => line.variantId),
    executor,
  );
  const after = deliveryFeeForApproved(
    before,
    lines.map((line) => ({
      ...(rates.get(line.variantId ?? 0) ?? { cost: null }),
      quantity: line.quantity,
      approvedQty: line.approvedQty,
    })),
  );
  return {
    ...orderData,
    deliveryFee: after.toFixed(2),
    shippingCost: (Number(orderData.shippingCost) - before + after).toFixed(2),
  };
}
