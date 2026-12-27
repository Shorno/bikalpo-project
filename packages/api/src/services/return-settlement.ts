import { invoice, order, orderReturn } from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, asc, eq, isNotNull, ne, type SQL } from "drizzle-orm";
import { allocateReturnSettlement } from "./buyer-return-qty";
import { bookSaleReturn } from "./order-sale-accounting";

const round = (value: number) => Math.round(value * 100) / 100;
const taka = (value: number) => `৳${value.toLocaleString("en-IN")}`;

/**
 * Takes a settled return off what the customer still owes, oldest invoice
 * first, on the invoices and on their orders. What they had already paid for
 * is owed back to them.
 */
export async function takeReturnOffDues(
  tx: any,
  input: { where: SQL | undefined; amount: number; capRefundAtPaid: boolean },
) {
  const invoices: Array<
    Pick<
      typeof invoice.$inferSelect,
      | "id"
      | "orderId"
      | "invoiceNumber"
      | "dueAmount"
      | "paidAmount"
      | "returnAmount"
    >
  > = input.where
    ? await tx.query.invoice.findMany({
        where: input.where,
        orderBy: [asc(invoice.createdAt), asc(invoice.id)],
        columns: {
          id: true,
          orderId: true,
          invoiceNumber: true,
          dueAmount: true,
          paidAmount: true,
          returnAmount: true,
        },
      })
    : [];
  // Refund or Adjust, the return first comes off what is still due
  // (oldest invoice first): money never paid can't be refunded.
  const plan = allocateReturnSettlement({
    invoices: invoices.map((inv) => ({
      id: inv.id,
      due: Number(inv.dueAmount) || 0,
      paid: Number(inv.paidAmount) || 0,
    })),
    amount: input.amount,
    capRefundAtPaid: input.capRefundAtPaid,
  });
  const byId = new Map(invoices.map((inv) => [inv.id, inv]));
  const takenPerOrder = new Map<number, number>();
  for (const { id, take } of plan.takes) {
    const inv = byId.get(id)!;
    await tx
      .update(invoice)
      .set({
        dueAmount: Math.max(0, round(Number(inv.dueAmount) - take)).toFixed(2),
        returnAmount: round(Number(inv.returnAmount) + take).toFixed(2),
      })
      .where(eq(invoice.id, id));
    takenPerOrder.set(
      inv.orderId,
      round((takenPerOrder.get(inv.orderId) ?? 0) + take),
    );
  }
  for (const [orderId, take] of takenPerOrder) {
    const parent = await tx.query.order.findFirst({
      where: eq(order.id, orderId),
      columns: { dueAmount: true, returnAmount: true },
    });
    if (!parent) continue;
    await tx
      .update(order)
      .set({
        dueAmount: Math.max(0, round(Number(parent.dueAmount) - take)).toFixed(
          2,
        ),
        returnAmount: round(Number(parent.returnAmount) + take).toFixed(2),
      })
      .where(eq(order.id, orderId));
  }
  return {
    ...plan,
    takes: plan.takes.map((row) => ({
      ...row,
      invoiceNumber: byId.get(row.id)!.invoiceNumber,
    })),
  };
}

/** What the settlement did, in the words shown on the return. */
export function returnSettlementNote(
  plan: Awaited<ReturnType<typeof takeReturnOffDues>>,
  input: { oneInvoice: boolean; customer: "buyer" | "customer" },
) {
  const taken =
    plan.takes.length === 0
      ? null
      : input.oneInvoice
        ? `${taka(plan.reversal)} taken off the invoice due.`
        : `${taka(plan.reversal)} taken off the due of ${plan.takes
            .map(
              ({ invoiceNumber, take }) => `${invoiceNumber} (${taka(take)})`,
            )
            .join(", ")}.`;
  return [
    taken,
    plan.refund > 0
      ? `${taka(plan.refund)} to give back to the ${input.customer}; pay from Finance.`
      : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * A consumer's return, approved after the delivery: it comes off the
 * retailer's sale and off what the consumer owes, as a wholesaler's settled
 * return does (client CONSUMER document, Step 19). The caller has already
 * claimed the return, so it can't be settled twice.
 */
export async function settleConsumerReturn(
  tx: any,
  input: {
    returnId: number;
    settlement: "refund" | "adjust";
    note?: string | null;
  },
) {
  const row = await tx.query.orderReturn.findFirst({
    where: eq(orderReturn.id, input.returnId),
    with: { order: { with: { items: true } } },
  });
  const delivered = and(
    eq(invoice.orderId, row.orderId),
    eq(invoice.deliveryStatus, "delivered"),
  );
  const bills: Array<typeof invoice.$inferSelect> =
    await tx.query.invoice.findMany({ where: delivered });
  if (bills.length === 0) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Only delivered goods can be returned. Cancel the order instead",
    });
  }

  const earlier: Array<typeof orderReturn.$inferSelect> =
    await tx.query.orderReturn.findMany({
      where: and(
        eq(orderReturn.orderId, row.orderId),
        ne(orderReturn.id, row.id),
        isNotNull(orderReturn.settlement),
      ),
    });
  for (const item of (row.items ?? []) as NonNullable<
    typeof orderReturn.$inferSelect.items
  >) {
    const line = row.order.items.find(
      (entry: { id: number }) => entry.id === item.orderItemId,
    );
    const back = [...earlier, row]
      .flatMap((entry) => entry.items ?? [])
      .filter(
        (entry: { orderItemId: number }) =>
          entry.orderItemId === item.orderItemId,
      )
      .reduce(
        (sum: number, entry: { quantity: number }) =>
          sum + Number(entry.quantity),
        0,
      );
    if (back > Number(line?.deliveredQty ?? 0)) {
      throw new ORPCError("BAD_REQUEST", {
        message: `${item.productName}: more returned than was delivered`,
      });
    }
  }

  // Never more than the goods were sold for, less an earlier return.
  const goods = bills.reduce(
    (sum, bill) => sum + Number(bill.subtotal) - Number(bill.discountAmount),
    0,
  );
  const returned = earlier.reduce(
    (sum, entry) => sum + Number(entry.settlementAmount ?? 0),
    0,
  );
  const amount = round(
    Math.max(0, Math.min(Number(row.totalAmount) || 0, goods - returned)),
  );

  const plan = await takeReturnOffDues(tx, {
    where: delivered,
    amount,
    capRefundAtPaid: true,
  });
  const note = returnSettlementNote(plan, {
    oneInvoice: bills.length === 1,
    customer: "customer",
  });
  await tx
    .update(orderReturn)
    .set({
      settlement: input.settlement,
      settlementAmount: amount.toFixed(2),
      collectedAt: row.collectedAt ?? new Date(),
      adminNotes: [input.note, note].filter(Boolean).join(" ") || null,
    })
    .where(eq(orderReturn.id, row.id));

  // Still owing for the goods they kept: the order stays due.
  const parent = await tx.query.order.findFirst({
    where: eq(order.id, row.orderId),
    columns: { dueAmount: true, paidAmount: true },
  });
  if (Number(parent.dueAmount) <= 0) {
    const nothingBack = plan.refund <= 0 && Number(parent.paidAmount) > 0;
    await tx
      .update(order)
      .set({ paymentStatus: nothingBack ? "paid" : "refunded" })
      .where(eq(order.id, row.orderId));
  }
  await bookSaleReturn(tx, row.id);
}
