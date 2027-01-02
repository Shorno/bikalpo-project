import { db } from "@bikalpo-project/db";
import { payment } from "@bikalpo-project/db/schema";
import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";

/** What only the buyer's own Pay now writes, at checkout or later. */
export const BUYER_PROVIDERS = ["store_cash", "manual_bank", "manual_online"];

/**
 * The transaction ID the buyer typed at checkout (client 2026-12-21). Only
 * the checkout writes these providers; receipts the seller records have their
 * own.
 */
export async function buyerPaymentReference(orderId: number) {
  const row = await db.query.payment.findFirst({
    where: and(
      eq(payment.orderId, orderId),
      isNotNull(payment.referenceNo),
      inArray(payment.paymentProvider, BUYER_PROVIDERS),
    ),
    columns: { referenceNo: true },
    orderBy: [asc(payment.id)],
  });
  return row?.referenceNo ?? null;
}

/** The payment the buyer says they made, until the seller receives it. */
export async function buyerSentPayment(
  orderId: number,
  tx: Pick<typeof db, "query"> = db,
) {
  const row = await tx.query.payment.findFirst({
    where: and(
      eq(payment.orderId, orderId),
      eq(payment.entryType, "payment"),
      eq(payment.status, "pending"),
      inArray(payment.paymentProvider, BUYER_PROVIDERS),
    ),
    columns: {
      id: true,
      amount: true,
      paymentMethod: true,
      referenceNo: true,
    },
    orderBy: [asc(payment.id)],
  });
  return row ?? null;
}
