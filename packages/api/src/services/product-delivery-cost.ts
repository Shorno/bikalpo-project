import { db } from "@bikalpo-project/db";
import { product, productVariant } from "@bikalpo-project/db/schema";
import { eq, inArray } from "drizzle-orm";
import { sumProductDeliveryCost } from "./product-delivery-cost-rule";

/** The delivery cost of these variants, read from their products. */
export async function getProductDeliveryCost(
  lines: Array<{ variantId: number; quantity: number }>,
) {
  const variantIds = [...new Set(lines.map((line) => line.variantId))].filter(
    (id) => Number.isInteger(id) && id > 0,
  );
  if (variantIds.length === 0) return 0;
  const rows = await db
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
  const byVariant = new Map(rows.map((row) => [row.variantId, row]));
  return sumProductDeliveryCost(
    lines.flatMap((line) => {
      const row = byVariant.get(line.variantId);
      return row
        ? [
            {
              quantity: line.quantity,
              cost: row.cost == null ? null : Number(row.cost),
              method: row.method,
              unit: row.unit,
              weightKg: Number(row.weightKg ?? 0),
            },
          ]
        : [];
    }),
  );
}
