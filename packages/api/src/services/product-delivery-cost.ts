import { db } from "@bikalpo-project/db";
import { sumProductDeliveryCost } from "./product-delivery-cost-rule";
import { getProductDeliveryRates } from "./product-delivery-rates";

/** The delivery cost of these variants, read from their products. */
export async function getProductDeliveryCost(
  lines: Array<{ variantId: number; quantity: number }>,
) {
  const rates = await getProductDeliveryRates(
    lines.map((line) => line.variantId),
    db,
  );
  return sumProductDeliveryCost(
    lines.flatMap((line) => {
      const rate = rates.get(line.variantId);
      return rate ? [{ ...rate, quantity: line.quantity }] : [];
    }),
  );
}
