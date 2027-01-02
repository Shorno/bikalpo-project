import { db } from "@bikalpo-project/db";
import { order, payment } from "@bikalpo-project/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  type CheckoutPaymentMethodInput,
  checkoutPaymentProvider,
  orderPaymentMethod,
} from "./checkout-payment";

/** The shop has accepted the order and has not handed it over yet. */
const PAYABLE_STATUSES = [
  "confirmed",
  "approved",
  "processing",
  "ready_for_dispatch",
  "partially_invoiced",
  "invoiced",
];

type PayableOrder = Pick<
  typeof order.$inferSelect,
  "id" | "isOpenOrder" | "shopId" | "status" | "dueAmount"
>;

/**
 * An open order is paid only after the chosen shop accepts it (client
 * 2027-01-02), and once: the shop confirms what the buyer sent.
 */
export async function canPayOpenOrder(
  found: PayableOrder,
  database: Pick<typeof db, "select"> = db,
) {
  if (
    !found.isOpenOrder ||
    !found.shopId ||
    !PAYABLE_STATUSES.includes(found.status) ||
    Number(found.dueAmount) <= 0
  ) {
    return false;
  }
  const [sent] = await database
    .select({ id: payment.id })
    .from(payment)
    .where(
      and(
        eq(payment.orderId, found.id),
        eq(payment.entryType, "payment"),
        inArray(payment.status, ["pending", "processing", "completed"]),
      ),
    )
    .limit(1);
  return !sent;
}

/** Keeps the buyer's method and reference, as Pay now at checkout does. */
export async function payOpenOrder(input: {
  userId: string;
  orderId: number;
  paymentMethod: NonNullable<CheckoutPaymentMethodInput>;
  paymentReference?: string;
}) {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT id FROM "order" WHERE id = ${input.orderId} FOR UPDATE`,
    );
    const found = await tx.query.order.findFirst({
      where: and(eq(order.id, input.orderId), eq(order.userId, input.userId)),
    });
    if (!found) throw new Error("Order not found.");
    if (!(await canPayOpenOrder(found, tx))) {
      throw new Error("This order cannot be paid now.");
    }
    await tx.insert(payment).values({
      orderId: found.id,
      paymentMethod: input.paymentMethod,
      paymentProvider: checkoutPaymentProvider(input.paymentMethod),
      referenceNo: input.paymentReference || null,
      status: "pending",
      amount: Number(found.dueAmount).toFixed(2),
    });
    await tx
      .update(order)
      .set({
        paymentMethod: orderPaymentMethod(input.paymentMethod),
        paymentPlan: "pay_now",
      })
      .where(eq(order.id, found.id));
    return found;
  });
}
