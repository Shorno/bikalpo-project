import { db } from "@bikalpo-project/db";
import {
  invoice,
  order,
  purchase,
  supplier,
  user,
} from "@bikalpo-project/db/schema";
import { and, eq, gte, isNotNull, lte, ne, sql } from "drizzle-orm";
import { dhakaDateString } from "../utils/date";
import { invoiceBalances } from "./invoice-balance";
import { billStatus, type PayableReportRow } from "./report-figures";

type Owner = { ownerId: string; ownerType: "shop" | "warehouse" };
type DatedRow = { at: Date; row: PayableReportRow };

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Reports > Accounts Payable Report (client's report.pdf and CONSUMER
 * document): one row per supplier bill that arrived in the dates, paid ones
 * too, the newest first. A bill's due is by the rule of Finance > Payable, so
 * Outstanding over all dates is what that page says is owed.
 */
export async function payableReport(
  owner: Owner,
  range: { startDate: string; endDate: string },
  today = dhakaDateString(),
): Promise<PayableReportRow[]> {
  const from = new Date(`${range.startDate}T00:00:00.000+06:00`);
  const to = new Date(`${range.endDate}T23:59:59.999+06:00`);
  const [invoices, manual] = await Promise.all([
    platformBills(owner, from, to, today),
    manualBills(owner, from, to, today),
  ]);
  return [...invoices, ...manual]
    .sort((a, b) => b.at.getTime() - a.at.getTime() || b.row.id - a.row.id)
    .map(({ row }) => row);
}

/** Delivered invoices of the wholesalers it orders from. */
async function platformBills(
  owner: Owner,
  from: Date,
  to: Date,
  today: string,
): Promise<DatedRow[]> {
  const deliveredAt = sql`COALESCE(${invoice.deliveredAt}, ${invoice.createdAt})`;
  const rows = await db
    .select({
      id: invoice.id,
      number: invoice.invoiceNumber,
      total: invoice.grandTotal,
      deliveredAt: invoice.deliveredAt,
      createdAt: invoice.createdAt,
      invoiceDueAt: invoice.paymentDueAt,
      orderDueAt: order.paymentDueAt,
      orderId: order.id,
      orderNumber: order.orderNumber,
      supplierId: order.warehouseId,
      name: user.name,
      warehouseName: user.warehouseName,
      phone: user.phoneNumber,
    })
    .from(invoice)
    .innerJoin(order, eq(invoice.orderId, order.id))
    .leftJoin(user, eq(order.warehouseId, user.id))
    .where(
      and(
        eq(order.userId, owner.ownerId),
        eq(order.orderType, "b2b"),
        isNotNull(order.warehouseId),
        ne(order.warehouseId, owner.ownerId),
        eq(invoice.deliveryStatus, "delivered"),
        sql`${deliveredAt} >= ${from.toISOString()}::timestamp`,
        sql`${deliveredAt} <= ${to.toISOString()}::timestamp`,
      ),
    );
  const balances = await invoiceBalances(rows.map((row) => row.orderId));
  return rows.flatMap((row) => {
    const at = row.deliveredAt ?? row.createdAt;
    const balance = balances.get(row.id);
    // What came back is not part of the bill any more.
    const total = round((Number(row.total) || 0) - (balance?.returned ?? 0));
    if (total <= 0) return [];
    const due = balance?.due ?? 0;
    const dueAt = row.invoiceDueAt ?? row.orderDueAt;
    const dueDay = dueAt ? dhakaDateString(dueAt) : null;
    return [
      {
        at,
        row: {
          kind: "invoice" as const,
          id: row.id,
          number: row.number,
          orderId: row.orderId,
          orderNumber: row.orderNumber,
          day: dhakaDateString(at),
          supplierKey: `user:${row.supplierId}`,
          supplier: row.warehouseName || row.name || "Supplier",
          phone: row.phone,
          dueDay,
          total,
          due,
          status: billStatus({ total, due, dueDay }, today),
        },
      },
    ];
  });
}

/** Bills of suppliers the owner added by hand; they carry no due date. */
async function manualBills(
  owner: Owner,
  from: Date,
  to: Date,
  today: string,
): Promise<DatedRow[]> {
  const rows = await db
    .select({
      id: purchase.id,
      number: purchase.purchaseNumber,
      billNumber: purchase.supplierInvoiceNo,
      total: purchase.total,
      due: purchase.dueAmount,
      receivedAt: purchase.receivedAt,
      supplierId: purchase.supplierId,
      supplier: supplier.name,
      phone: supplier.phone,
    })
    .from(purchase)
    .innerJoin(supplier, eq(purchase.supplierId, supplier.id))
    .where(
      and(
        eq(purchase.warehouseId, owner.ownerId),
        eq(purchase.ownerType, owner.ownerType),
        eq(purchase.status, "received"),
        gte(purchase.receivedAt, from),
        lte(purchase.receivedAt, to),
      ),
    );
  return rows.flatMap((row) => {
    if (!row.receivedAt) return [];
    const total = Number(row.total) || 0;
    const due = Math.max(0, Number(row.due) || 0);
    return [
      {
        at: row.receivedAt,
        row: {
          kind: "manual" as const,
          id: row.id,
          number: row.billNumber?.trim() || row.number,
          orderId: null,
          orderNumber: row.number,
          day: dhakaDateString(row.receivedAt),
          supplierKey: `supplier:${row.supplierId}`,
          supplier: row.supplier,
          phone: row.phone,
          dueDay: null,
          total,
          due,
          status: billStatus({ total, due, dueDay: null }, today),
        },
      },
    ];
  });
}
