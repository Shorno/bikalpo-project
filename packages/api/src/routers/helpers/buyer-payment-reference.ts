import { db } from "@bikalpo-project/db";
import { payment } from "@bikalpo-project/db/schema";
import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";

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
      inArray(payment.paymentProvider, [
        "store_cash",
        "manual_bank",
        "manual_online",
      ]),
    ),
    columns: { referenceNo: true },
    orderBy: [asc(payment.id)],
  });
  return row?.referenceNo ?? null;
}
