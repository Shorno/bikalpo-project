import { db } from "@bikalpo-project/db";
import { customerAssignment, user } from "@bikalpo-project/db/schema";
import { and, eq } from "drizzle-orm";

export type EstimateReference = {
  id: string;
  name: string;
  phone: string | null;
  /** True when it is the salesman the supplier assigned to this buyer. */
  assigned: boolean;
};

/**
 * An estimate's Reference (client 2026-12-18): the supplier's salesman. The
 * one who made the estimate when there is one; else the salesman the
 * supplier assigned to this customer; else none (Direct).
 */
export async function estimateReference(input: {
  salesmanId: string | null;
  warehouseId: string | null;
  customerId: string;
}): Promise<EstimateReference | null> {
  let salesmanId = input.salesmanId;
  let assigned = false;
  if (!salesmanId && input.warehouseId) {
    const [row] = await db
      .select({ salesmanId: customerAssignment.salesmanId })
      .from(customerAssignment)
      .where(
        and(
          eq(customerAssignment.warehouseId, input.warehouseId),
          eq(customerAssignment.customerId, input.customerId),
        ),
      )
      .limit(1);
    salesmanId = row?.salesmanId ?? null;
    assigned = salesmanId !== null;
  }
  if (!salesmanId) return null;
  const [person] = await db
    .select({ id: user.id, name: user.name, phone: user.phoneNumber })
    .from(user)
    .where(eq(user.id, salesmanId))
    .limit(1);
  if (!person) return null;
  return { id: person.id, name: person.name, phone: person.phone, assigned };
}
