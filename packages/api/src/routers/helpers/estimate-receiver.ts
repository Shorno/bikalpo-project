import { db } from "@bikalpo-project/db";
import { estimate } from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, eq, inArray, isNotNull, or, type SQL } from "drizzle-orm";

/** Statuses the buyer can act on: Accept converts, Reject ends it. */
export const RECEIVER_OPEN_STATUSES = ["sent", "approved"] as const;

/**
 * Estimates the buyer (retailer or wholesaler) sees: once sent to them, and
 * after they accepted or rejected it (client 2026-12-14). One the seller
 * rejected before sending (sentAt empty) stays the seller's.
 */
export function receiverVisibleCondition(receiverId: string): SQL {
  return and(
    eq(estimate.customerId, receiverId),
    or(
      inArray(estimate.status, ["sent", "approved", "converted"]),
      and(eq(estimate.status, "rejected"), isNotNull(estimate.sentAt)),
    ),
  ) as SQL;
}

/**
 * The buyer rejects an estimate they received (client 2026-12-14: the
 * retailer accepts or rejects). It ends the estimate; the seller sees Reject.
 */
export async function rejectReceivedEstimate(input: {
  estimateId: number;
  receiverId: string;
}) {
  const row = await db.query.estimate.findFirst({
    where: eq(estimate.id, input.estimateId),
    columns: { id: true, customerId: true, status: true, sentAt: true },
  });
  if (!row || row.customerId !== input.receiverId) {
    throw new ORPCError("NOT_FOUND", { message: "Estimate not found" });
  }
  if (
    !RECEIVER_OPEN_STATUSES.includes(
      row.status as (typeof RECEIVER_OPEN_STATUSES)[number],
    )
  ) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Only an estimate waiting for your answer can be rejected",
    });
  }

  const now = new Date();
  const [updated] = await db
    .update(estimate)
    .set({
      status: "rejected",
      rejectedAt: now,
      // The buyer had it, so it stays in their list as rejected.
      sentAt: row.sentAt ?? now,
    })
    .where(
      and(
        eq(estimate.id, input.estimateId),
        eq(estimate.customerId, input.receiverId),
        inArray(estimate.status, [...RECEIVER_OPEN_STATUSES]),
      ),
    )
    .returning({ id: estimate.id });

  if (!updated) {
    throw new ORPCError("CONFLICT", {
      message: "This estimate was already answered",
    });
  }
  return { success: true };
}
