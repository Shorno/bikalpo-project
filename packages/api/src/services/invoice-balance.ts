import { db } from "@bikalpo-project/db";
import {
  deliveryGroupInvoice,
  invoice,
  warehouseDueCollection,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, sum } from "drizzle-orm";
import {
  type SplitInvoice,
  splitPaymentsByInvoice,
} from "../routers/helpers/payment-invoice-split";
import { invoiceDuesOf, loadOrderPayments } from "./supplier-order-pay";

export type InvoicePayment = {
  date: Date;
  method: string;
  amount: number;
  reference: string | null;
};

export type InvoiceBalance = {
  paid: number;
  returned: number;
  due: number;
  /** The recorded payments that went to this invoice, newest first. */
  payments: InvoicePayment[];
};

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * What an invoice still owes. A payment can be on record in one place only:
 * an order's payment was not always written on its invoices (it is since
 * 2026-12-23, see order-invoice-payment), and older invoices were paid with
 * no payment record. So an invoice owes only what neither shows as paid.
 * What a rider or a due collection took is in neither, and comes off as well.
 */
export function invoiceDue(input: {
  /** The due written on the invoice. */
  saved: number;
  /** Total less returns less the recorded payments. */
  unpaid: number;
  collected: number;
}) {
  return round(
    Math.max(0, Math.min(input.saved, input.unpaid) - input.collected),
  );
}

/** Money collected per invoice, by the rider or as a due collection. */
async function invoiceCollectedAmounts(invoiceIds: number[]) {
  const collected = new Map<number, number>();
  if (invoiceIds.length === 0) return collected;
  const [deliveries, dues] = await Promise.all([
    db
      .select({
        invoiceId: deliveryGroupInvoice.invoiceId,
        amount: sum(deliveryGroupInvoice.amountCollected),
      })
      .from(deliveryGroupInvoice)
      .where(inArray(deliveryGroupInvoice.invoiceId, invoiceIds))
      .groupBy(deliveryGroupInvoice.invoiceId),
    db
      .select({
        invoiceId: warehouseDueCollection.invoiceId,
        amount: sum(warehouseDueCollection.amount),
      })
      .from(warehouseDueCollection)
      .where(inArray(warehouseDueCollection.invoiceId, invoiceIds))
      .groupBy(warehouseDueCollection.invoiceId),
  ]);
  for (const row of [...deliveries, ...dues]) {
    collected.set(
      row.invoiceId,
      (collected.get(row.invoiceId) ?? 0) + Number(row.amount ?? 0),
    );
  }
  return collected;
}

/**
 * Paid, returned and due of every invoice of these orders, for the seller's
 * Sales page. By the rule customer Pay and Payment History split payments.
 */
export async function invoiceBalances(orderIds: number[]) {
  const balances = new Map<number, InvoiceBalance>();
  if (orderIds.length === 0) return balances;

  const loaded = await loadOrderPayments(db, [...new Set(orderIds)]);
  const { invoices, payments, allocationsByPayment } = loaded;
  const collected = await invoiceCollectedAmounts(
    invoices.map((item) => item.id),
  );

  const unpaid = new Map<number, number>();
  for (const list of invoiceDuesOf(loaded).values()) {
    for (const item of list) unpaid.set(item.id, item.due);
  }

  // Which payment went to which invoice, as the customer's Payment History
  // shows it: by the invoice totals, before returns.
  const splitInvoices = new Map<number, SplitInvoice[]>();
  for (const item of invoices) {
    if (item.orderId == null) continue;
    const list = splitInvoices.get(item.orderId) ?? [];
    list.push({ id: item.id, total: Number(item.total) });
    splitInvoices.set(item.orderId, list);
  }
  const pieces = splitPaymentsByInvoice(
    payments,
    splitInvoices,
    allocationsByPayment,
  );
  const paymentsByInvoice = new Map<number, InvoicePayment[]>();
  for (const item of payments) {
    for (const piece of pieces.get(item.id) ?? []) {
      if (piece.invoiceId == null) continue;
      const list = paymentsByInvoice.get(piece.invoiceId) ?? [];
      list.push({
        date: item.date,
        method: item.method,
        amount: piece.amount,
        reference: item.reference,
      });
      paymentsByInvoice.set(piece.invoiceId, list);
    }
  }

  for (const item of invoices) {
    const taken = collected.get(item.id) ?? 0;
    const own = (paymentsByInvoice.get(item.id) ?? []).sort(
      (a, b) => b.date.getTime() - a.date.getTime(),
    );
    const returned = Number(item.returned ?? 0);
    const due = invoiceDue({
      saved: Number(item.due),
      unpaid: unpaid.get(item.id) ?? 0,
      collected: taken,
    });
    balances.set(item.id, {
      returned,
      due,
      // More than the invoice owes when goods came back after it was paid.
      paid: round(
        Math.max(
          Number(item.total) - returned - due,
          own.reduce((sum, payment) => sum + payment.amount, taken),
        ),
      ),
      payments: own,
    });
  }
  return balances;
}

/**
 * What is owed on these orders now: their delivered invoices, by the rule of
 * Finance > Receivable and Payable. Goods still on their way are not owed
 * (user 2026-12-27, after Step 08 of the client's CONSUMER document).
 */
export async function deliveredDue(orderIds: number[]) {
  if (orderIds.length === 0) return 0;
  const [delivered, balances] = await Promise.all([
    db
      .select({ id: invoice.id })
      .from(invoice)
      .where(
        and(
          inArray(invoice.orderId, orderIds),
          eq(invoice.deliveryStatus, "delivered"),
        ),
      ),
    invoiceBalances(orderIds),
  ]);
  return round(
    delivered.reduce((sum, row) => sum + (balances.get(row.id)?.due ?? 0), 0),
  );
}
