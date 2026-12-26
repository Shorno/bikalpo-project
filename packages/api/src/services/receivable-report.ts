import { db } from "@bikalpo-project/db";
import { invoice, warehousePosSale } from "@bikalpo-project/db/schema";
import { and, eq, gt, gte, inArray, lte, sql } from "drizzle-orm";
import { loadCustomers } from "../routers/customer-pages";
import { dhakaDateString } from "../utils/date";
import { invoiceBalances } from "./invoice-balance";
import { billStatus, type ReceivableReportRow } from "./report-figures";

type Owner = { ownerId: string; ownerType: "shop" | "warehouse" };

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Reports > Accounts Receivable Report (client's report.pdf and CONSUMER
 * document): one row per invoice delivered in the dates, paid ones too, the
 * newest first. Customers and dues are those of Finance > Receivable, so
 * Outstanding over all dates is what that page says customers owe.
 */
export async function receivableReport(
  owner: Owner,
  range: { startDate: string; endDate: string },
  today = dhakaDateString(),
): Promise<ReceivableReportRow[]> {
  const from = new Date(`${range.startDate}T00:00:00.000+06:00`);
  const to = new Date(`${range.endDate}T23:59:59.999+06:00`);
  const customers = await loadCustomers(owner, { everyBuyer: true });
  const byOrder = new Map(
    customers.flatMap((customer) =>
      customer.orders.map((item) => [item.id, customer] as const),
    ),
  );
  const byPosId = new Map(
    customers.flatMap((customer) =>
      customer.posId === null ? [] : [[customer.posId, customer] as const],
    ),
  );
  const orderIds = [...byOrder.keys()];
  const posIds = [...byPosId.keys()];
  const deliveredAt = sql`COALESCE(${invoice.deliveredAt}, ${invoice.createdAt})`;
  const [invoices, sales] = await Promise.all([
    orderIds.length
      ? db
          .select({
            id: invoice.id,
            orderId: invoice.orderId,
            number: invoice.invoiceNumber,
            total: invoice.grandTotal,
            deliveredAt: invoice.deliveredAt,
            createdAt: invoice.createdAt,
            dueAt: invoice.paymentDueAt,
          })
          .from(invoice)
          .where(
            and(
              inArray(invoice.orderId, orderIds),
              eq(invoice.deliveryStatus, "delivered"),
              sql`${deliveredAt} >= ${from.toISOString()}::timestamp`,
              sql`${deliveredAt} <= ${to.toISOString()}::timestamp`,
            ),
          )
      : [],
    // A counter sale is paid at the till; only one with a due left is owed.
    posIds.length
      ? db
          .select({
            id: warehousePosSale.id,
            customerId: warehousePosSale.customerId,
            number: warehousePosSale.invoiceNo,
            total: warehousePosSale.total,
            due: warehousePosSale.due,
            createdAt: warehousePosSale.createdAt,
          })
          .from(warehousePosSale)
          .where(
            and(
              eq(
                owner.ownerType === "shop"
                  ? warehousePosSale.shopId
                  : warehousePosSale.warehouseId,
                owner.ownerId,
              ),
              inArray(warehousePosSale.customerId, posIds),
              eq(warehousePosSale.status, "completed"),
              gt(warehousePosSale.due, "0"),
              gte(warehousePosSale.createdAt, from),
              lte(warehousePosSale.createdAt, to),
            ),
          )
      : [],
  ]);
  const balances = await invoiceBalances(invoices.map((row) => row.orderId));

  type Bill = Pick<
    ReceivableReportRow,
    "kind" | "id" | "number" | "dueDay" | "total" | "due"
  >;
  const dated = (
    customer: (typeof customers)[number],
    at: Date,
    bill: Bill,
  ) => ({
    at,
    row: {
      ...bill,
      day: dhakaDateString(at),
      customerKey: customer.key,
      customer: customer.name,
      phone: customer.phone,
      status: billStatus(bill, today, { partial: true }),
    },
  });
  return [
    ...invoices.flatMap((row) => {
      const customer = byOrder.get(row.orderId);
      const balance = balances.get(row.id);
      // What came back is not part of the invoice any more.
      const total = round((Number(row.total) || 0) - (balance?.returned ?? 0));
      if (!customer || total <= 0) return [];
      return [
        dated(customer, row.deliveredAt ?? row.createdAt, {
          kind: "invoice",
          id: row.id,
          number: row.number,
          dueDay: row.dueAt ? dhakaDateString(row.dueAt) : null,
          total,
          due: balance?.due ?? 0,
        }),
      ];
    }),
    ...sales.flatMap((row) => {
      const customer = row.customerId ? byPosId.get(row.customerId) : null;
      if (!customer) return [];
      return [
        dated(customer, row.createdAt, {
          kind: "pos",
          id: row.id,
          number: row.number,
          dueDay: null,
          total: Number(row.total) || 0,
          due: Number(row.due) || 0,
        }),
      ];
    }),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime() || b.row.id - a.row.id)
    .map(({ row }) => row);
}
