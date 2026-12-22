import { invoice } from "@bikalpo-project/db/schema";
import { asc, eq } from "drizzle-orm";
import { purchaseOrderInvoices } from "../routers/helpers/purchase-order-board";

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * How a payment of an order pays its invoices: oldest first, each up to its
 * due. What is left over stays on the order for its next invoice.
 */
export function allocateOrderPayment(
  invoices: Array<{ id: number; paid: number; due: number }>,
  amount: number,
) {
  let left = round(Math.max(0, amount));
  const updates: Array<{ id: number; paid: number; due: number }> = [];
  for (const row of invoices) {
    const take = round(Math.min(left, Math.max(0, row.due)));
    if (take <= 0) continue;
    updates.push({
      id: row.id,
      paid: round(row.paid + take),
      due: round(row.due - take),
    });
    left = round(left - take);
  }
  return updates;
}

/**
 * Write a payment recorded on an order on its invoices too. Without this the
 * invoices kept their full due after the order was paid, and a later return
 * came off that due instead of being owed back (2026-12-23).
 */
export async function applyOrderPaymentToInvoices(
  tx: any,
  input: {
    orderId: number;
    warehouseId: string | null;
    amount: number;
    paidAt: Date;
  },
) {
  const rows: Array<{
    id: number;
    invoiceType: string | null;
    paymentStatus: string;
    paid: string;
    due: string;
  }> = await tx
    .select({
      id: invoice.id,
      invoiceType: invoice.invoiceType,
      paymentStatus: invoice.paymentStatus,
      paid: invoice.paidAmount,
      due: invoice.dueAmount,
    })
    .from(invoice)
    .where(eq(invoice.orderId, input.orderId))
    .orderBy(asc(invoice.createdAt), asc(invoice.id))
    .for("update");
  const statuses = new Map(rows.map((row) => [row.id, row.paymentStatus]));
  const updates = allocateOrderPayment(
    purchaseOrderInvoices(input.warehouseId, rows).map((row) => ({
      id: row.id,
      paid: Number(row.paid),
      due: Number(row.due),
    })),
    input.amount,
  );
  for (const row of updates) {
    await tx
      .update(invoice)
      .set({
        paidAmount: row.paid.toFixed(2),
        dueAmount: row.due.toFixed(2),
        // As customer Pay and supplier Pay mark it.
        ...(row.due <= 0 && statuses.get(row.id) === "unpaid"
          ? { paymentStatus: "collected" as const }
          : {}),
        updatedAt: input.paidAt,
      })
      .where(eq(invoice.id, row.id));
  }
  return updates;
}
