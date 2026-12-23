import {
  financePaymentAccount,
  invoice,
  order,
  payment,
  paymentAllocation,
  purchase,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import {
  openInvoiceBalances,
  type PaymentPiece,
  type SplitInvoice,
} from "../routers/helpers/payment-invoice-split";
import { localDateString } from "../utils/date";
import { billIdPrefix, formatBillId, maxBillSerial } from "./bill-id";
import type { ManualPurchaseScope } from "./manual-purchase";
import { bookOrderPayment } from "./order-sale-accounting";
import { postPurchaseJournal } from "./purchase-accounting";
import { appendOrderPurchaseEvent } from "./purchase-history";

/**
 * Supplier Pay (client 2026-12-17): the buyer pays a supplier order from the
 * supplier's Purchase History. The form's Reference lists the order's due
 * invoices; each payment records how much went to each invoice
 * (payment_allocation), so every invoice's paid amount can be tracked.
 */

const toMoney = (value: number) => Math.round(value * 100) / 100;

export type OrderInvoiceDue = {
  id: number;
  number: string;
  date: Date;
  total: number;
  due: number;
};

/**
 * Next bill number of a supplier payment: BL-YYMMDD-Serial, after the
 * buyer's highest of the day among its payments (orders and manual
 * purchases alike).
 */
export async function nextPaymentBillNo(
  tx: any,
  ownerId: string,
  date: Date = new Date(),
) {
  const prefix = billIdPrefix(date);
  const [row] = await tx
    .select({ serial: maxBillSerial(payment.billNo, prefix) })
    .from(payment)
    .leftJoin(order, eq(order.id, payment.orderId))
    .leftJoin(purchase, eq(purchase.id, payment.purchaseId))
    .where(
      and(
        sql`${payment.billNo} like ${`${prefix}%`}`,
        or(eq(order.userId, ownerId), eq(purchase.warehouseId, ownerId)),
      ),
    );
  return formatBillId(prefix, Number(row?.serial ?? 0) + 1);
}

/** Serialises bill numbers per buyer, so two payments never share one. */
export async function lockPaymentBillNo(tx: any, ownerId: string) {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`payment-bill:${ownerId}`}))`,
  );
}

/**
 * What an invoice can still be owed: its total less anything returned, so a
 * cancelled (returned) invoice owes nothing (client 2026-12-18 Returns).
 */
function owedTotal(item: { total: string; returned: string | null }) {
  return Math.max(0, Number(item.total) - Number(item.returned ?? 0));
}

/** The orders' invoices, oldest first, and their completed payments. */
export async function loadOrderPayments(tx: any, orderIds: number[]) {
  const invoices: Array<{
    id: number;
    orderId: number | null;
    invoiceNumber: string;
    createdAt: Date;
    total: string;
    returned: string | null;
    due: string;
  }> = await tx
    .select({
      id: invoice.id,
      orderId: invoice.orderId,
      invoiceNumber: invoice.invoiceNumber,
      createdAt: invoice.createdAt,
      total: invoice.grandTotal,
      returned: invoice.returnAmount,
      due: invoice.dueAmount,
    })
    .from(invoice)
    .where(inArray(invoice.orderId, orderIds))
    .orderBy(invoice.createdAt, invoice.id);

  const payments: Array<{
    id: number;
    orderId: number | null;
    amount: string;
    method: string;
    reference: string | null;
    createdAt: Date;
    completedAt: Date | null;
  }> = await tx
    .select({
      id: payment.id,
      orderId: payment.orderId,
      amount: payment.amount,
      method: payment.paymentMethod,
      reference: payment.referenceNo,
      createdAt: payment.createdAt,
      completedAt: payment.completedAt,
    })
    .from(payment)
    .where(
      and(
        inArray(payment.orderId, orderIds),
        eq(payment.status, "completed"),
        eq(payment.entryType, "payment"),
      ),
    );

  const invoiceIds = new Set(invoices.map((item) => item.id));
  const allocations: Array<{
    paymentId: number;
    invoiceId: number;
    amount: string;
  }> =
    payments.length === 0
      ? []
      : await tx
          .select({
            paymentId: paymentAllocation.paymentId,
            invoiceId: paymentAllocation.invoiceId,
            amount: paymentAllocation.amount,
          })
          .from(paymentAllocation)
          .where(
            inArray(
              paymentAllocation.paymentId,
              payments.map((item) => item.id),
            ),
          );
  const allocationsByPayment = new Map<number, PaymentPiece[]>();
  for (const item of allocations) {
    if (!invoiceIds.has(item.invoiceId)) continue;
    const list = allocationsByPayment.get(item.paymentId) ?? [];
    list.push({ invoiceId: item.invoiceId, amount: Number(item.amount) });
    allocationsByPayment.set(item.paymentId, list);
  }

  return {
    invoices,
    payments: payments.map((item) => ({
      id: item.id,
      orderId: item.orderId,
      amount: Number(item.amount),
      method: item.method,
      reference: item.reference,
      date: item.completedAt ?? item.createdAt,
    })),
    allocationsByPayment,
  };
}

/**
 * Each order's invoices, oldest first, with what is still due on each: the
 * order's recorded allocations first, then its other payments oldest first
 * (the rule Payment History uses, so both always agree).
 */
export async function orderInvoiceDues(
  tx: any,
  orderIds: number[],
): Promise<Map<number, OrderInvoiceDue[]>> {
  if (orderIds.length === 0) return new Map();
  return invoiceDuesOf(await loadOrderPayments(tx, orderIds));
}

/** orderInvoiceDues on orders already loaded. */
export function invoiceDuesOf({
  invoices,
  payments,
  allocationsByPayment,
}: Awaited<ReturnType<typeof loadOrderPayments>>) {
  const result = new Map<number, OrderInvoiceDue[]>();
  const splitInvoices = new Map<number, SplitInvoice[]>();
  for (const item of invoices) {
    if (item.orderId == null) continue;
    const list = splitInvoices.get(item.orderId) ?? [];
    list.push({ id: item.id, total: owedTotal(item) });
    splitInvoices.set(item.orderId, list);
  }
  const open = openInvoiceBalances(
    payments,
    splitInvoices,
    allocationsByPayment,
  );

  for (const item of invoices) {
    if (item.orderId == null) continue;
    const list = result.get(item.orderId) ?? [];
    list.push({
      id: item.id,
      number: item.invoiceNumber,
      date: item.createdAt,
      total: Number(item.total),
      due: toMoney(open.get(item.id) ?? 0),
    });
    result.set(item.orderId, list);
  }
  return result;
}

/**
 * The payment's date: now when it is today, else noon of the chosen day
 * (so it sorts on that day in every time zone the app shows).
 */
export function paymentDateTime(day?: string | null) {
  const now = new Date();
  if (!day || day === localDateString(now)) return now;
  const chosen = new Date(`${day}T12:00:00`);
  if (Number.isNaN(chosen.getTime())) {
    throw new Error("Payment date is not valid");
  }
  if (chosen.getTime() > now.getTime()) {
    throw new Error("Payment date cannot be in the future");
  }
  return chosen;
}

export async function payOrderInvoices(
  tx: any,
  scope: ManualPurchaseScope,
  input: {
    amount: number;
    idempotencyKey: string;
    invoiceIds: number[];
    orderId: number;
    paymentAccountId: number;
    paymentDate?: string | null;
    paymentMethod: string;
  },
) {
  const existing = await tx.query.payment.findFirst({
    where: eq(payment.idempotencyKey, input.idempotencyKey),
  });
  if (existing?.status === "completed") return existing;

  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`order-pay:${input.orderId}`}))`,
  );
  const purchaseOrder = await tx.query.order.findFirst({
    where: eq(order.id, input.orderId),
  });
  if (
    !purchaseOrder ||
    purchaseOrder.userId !== scope.ownerId ||
    purchaseOrder.orderType !== "b2b"
  ) {
    throw new Error("Order was not found");
  }
  if (["cancelled", "returned"].includes(purchaseOrder.status)) {
    throw new Error("A cancelled or returned order cannot receive payments");
  }

  const wanted = [...new Set(input.invoiceIds)];
  if (wanted.length === 0) throw new Error("Select at least one invoice");
  const dues = (await orderInvoiceDues(tx, [input.orderId])).get(input.orderId);
  const selected = wanted.map((id) => dues?.find((item) => item.id === id));
  if (selected.some((item) => !item)) {
    throw new Error("An invoice does not belong to this order");
  }
  const picked = selected as OrderInvoiceDue[];
  const paid = picked.find((item) => item.due <= 0);
  if (paid) throw new Error(`${paid.number} has nothing due`);

  const totalDue = toMoney(picked.reduce((sum, item) => sum + item.due, 0));
  let amount = toMoney(input.amount);
  if (picked.length === 1) {
    if (amount <= 0) throw new Error("Amount must be greater than zero");
    if (amount > totalDue + 0.005) {
      throw new Error(
        `Amount exceeds ${picked[0]!.number}'s due of Tk${totalDue.toFixed(2)}`,
      );
    }
  } else {
    // Several invoices: each is paid in full, so the amount is their sum.
    if (Math.abs(amount - totalDue) > 0.01) {
      throw new Error(
        `With several invoices the amount is their total due, Tk${totalDue.toFixed(2)}`,
      );
    }
    amount = totalDue;
  }
  const orderDue = toMoney(Number(purchaseOrder.dueAmount));
  if (amount > orderDue + 0.01) {
    throw new Error(
      `Amount exceeds the order's due of Tk${orderDue.toFixed(2)}`,
    );
  }

  const account = await tx.query.financePaymentAccount.findFirst({
    where: and(
      eq(financePaymentAccount.id, input.paymentAccountId),
      eq(financePaymentAccount.ownerId, scope.ownerId),
      eq(financePaymentAccount.ownerType, scope.ownerType),
      eq(financePaymentAccount.isActive, true),
    ),
  });
  if (!account) throw new Error("Payment account was not found");

  const completedAt = paymentDateTime(input.paymentDate);
  await lockPaymentBillNo(tx, scope.ownerId);
  const billNo = await nextPaymentBillNo(tx, scope.ownerId);
  const reference = picked
    .map((item) => item.number)
    .join(", ")
    .slice(0, 180);

  const [created] = await tx
    .insert(payment)
    .values({
      amount: amount.toFixed(2),
      billNo,
      completedAt,
      idempotencyKey: input.idempotencyKey,
      orderId: input.orderId,
      paymentAccountId: input.paymentAccountId,
      paymentMethod: input.paymentMethod,
      paymentProvider: "manual",
      purchasePurpose: "payable_settlement",
      purchaseTiming: "after_receipt",
      referenceNo: reference,
      status: "completed",
      verifiedAt: completedAt,
    })
    .returning();
  if (!created) throw new Error("Payment could not be recorded");

  // One allocation per invoice: the whole due of each when several are
  // paid, or the amount typed when one is.
  const pieces = picked.map((item) => ({
    item,
    amount: picked.length === 1 ? amount : item.due,
  }));
  await tx.insert(paymentAllocation).values(
    pieces.map((piece) => ({
      paymentId: created.id,
      invoiceId: piece.item.id,
      amount: piece.amount.toFixed(2),
    })),
  );
  for (const piece of pieces) {
    const dueAfter = toMoney(Math.max(0, piece.item.due - piece.amount));
    await tx
      .update(invoice)
      .set({
        dueAmount: dueAfter.toFixed(2),
        paidAmount: toMoney(piece.item.total - dueAfter).toFixed(2),
        ...(dueAfter <= 0
          ? {
              paymentStatus: sql`case when ${invoice.paymentStatus} = 'unpaid' then 'collected'::invoice_payment_status else ${invoice.paymentStatus} end`,
            }
          : {}),
        updatedAt: completedAt,
      })
      .where(eq(invoice.id, piece.item.id));
  }

  const paidAmount = toMoney(Number(purchaseOrder.paidAmount) + amount);
  const dueAmount = toMoney(Math.max(0, orderDue - amount));
  const paymentStatus = dueAmount <= 0 ? "paid" : "partial";
  await tx
    .update(order)
    .set({
      dueAmount: dueAmount.toFixed(2),
      paidAmount: paidAmount.toFixed(2),
      paymentStatus,
      updatedAt: new Date(),
    })
    .where(eq(order.id, input.orderId));

  await postPurchaseJournal(tx, {
    actorId: scope.actorId,
    amount,
    idempotencyKey: `supplier-order-pay:${created.id}:journal`,
    memo: `Supplier payment ${billNo} for ${purchaseOrder.orderNumber} (${reference})`,
    ownerId: scope.ownerId,
    ownerType: scope.ownerType,
    paymentAccountId: input.paymentAccountId,
    sourceId: String(created.id),
    sourceType: "payment",
    transactionDate: localDateString(completedAt),
    transactionType: "supplier_payment",
  });
  // The same money, in the books of the wholesaler who received it.
  await bookOrderPayment(tx, {
    source: { kind: "payment", id: created.id },
    order: purchaseOrder,
    amount,
    paidAt: completedAt,
    method: input.paymentMethod,
    reference,
  });

  await appendOrderPurchaseEvent(tx, {
    actorId: scope.actorId,
    amount,
    category: "payment",
    description: `Payment ${billNo} recorded for ${reference}`,
    eventType: "payment_completed",
    fromState: String(purchaseOrder.paymentStatus),
    idempotencyKey: `supplier-order-pay:${created.id}:completed`,
    metadata: {
      billNo,
      dueAfter: dueAmount,
      invoices: pieces.map((piece) => ({
        invoiceId: piece.item.id,
        amount: piece.amount,
      })),
      paymentAccountId: input.paymentAccountId,
      paymentMethod: input.paymentMethod,
      purpose: "payable_settlement",
    },
    occurredAt: completedAt,
    orderId: input.orderId,
    ownerId: scope.ownerId,
    reference: billNo,
    toState: paymentStatus,
  });

  return created;
}
