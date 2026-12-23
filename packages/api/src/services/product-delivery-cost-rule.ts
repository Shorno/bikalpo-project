import {
  deliveryMethodFromUnit,
  isDeliveryCostMethod,
} from "@bikalpo-project/db/product-client-options";

export type DeliveryCostLine = {
  quantity: number;
  /** The product's Default Delivery Cost, null when not set. */
  cost: number | null;
  /** The product's Delivery Cost Counting. */
  method?: string | null;
  /** Older products only have the unit the cost is charged per. */
  unit?: string | null;
  /** Weight of one variant, for Per KG. */
  weightKg?: number | null;
};

/**
 * What a cart costs to deliver, from its products (client 2026-12-21): cost
 * per unit times quantity, added up. Per KG counts the weight; Fixed Per
 * Order and Area Based are one charge for the whole order, the highest in
 * the cart. The other methods count units for now, as the client asked.
 */
export function sumProductDeliveryCost(lines: DeliveryCostLine[]) {
  let counted = 0;
  let perOrder = 0;
  for (const line of lines) {
    const cost = Number(line.cost ?? 0);
    const quantity = Number(line.quantity);
    if (!(cost > 0) || !(quantity > 0)) continue;
    const method = isDeliveryCostMethod(line.method)
      ? line.method
      : (deliveryMethodFromUnit(line.unit) ?? "per_unit");
    if (method === "free") continue;
    if (method === "fixed_per_order" || method === "area_based") {
      perOrder = Math.max(perOrder, cost);
      continue;
    }
    const weight = Number(line.weightKg ?? 0);
    counted +=
      cost * quantity * (method === "per_kg" && weight > 0 ? weight : 1);
  }
  return Math.round((counted + perOrder + Number.EPSILON) * 100) / 100;
}

/**
 * An order's delivery fee once the seller approved other quantities (user
 * 2026-12-23): it moves with what the products cost to deliver, so half the
 * cylinders cost half. A fee that did not come from the products, such as a
 * flat or typed one, stays as it is.
 */
export function deliveryFeeForApproved(
  deliveryFee: number,
  lines: Array<DeliveryCostLine & { approvedQty: number }>,
) {
  if (!(deliveryFee > 0)) return 0;
  if (lines.every((line) => line.approvedQty === line.quantity)) {
    return deliveryFee;
  }
  const ordered = sumProductDeliveryCost(lines);
  if (ordered <= 0) return deliveryFee;
  const approved = sumProductDeliveryCost(
    lines.map((line) => ({ ...line, quantity: line.approvedQty })),
  );
  return (
    Math.round(((deliveryFee * approved) / ordered + Number.EPSILON) * 100) /
    100
  );
}
