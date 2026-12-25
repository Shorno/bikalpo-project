import { db } from "@bikalpo-project/db";
import {
  invoice,
  order,
  purchase,
  supplier,
  user,
} from "@bikalpo-project/db/schema";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { dhakaDateString } from "../utils/date";
import {
  type PurchaseReportRow,
  purchaseOrderFigures,
  reportNet,
} from "./report-figures";
import { settledReturns } from "./sales-report";

type Owner = { ownerId: string; ownerType: "shop" | "warehouse" };
type DatedRow = { at: Date; row: PurchaseReportRow };

/**
 * Reports > Purchase Report (client's CONSUMER document): one row per purchase
 * order that arrived in the dates, the newest first. The same purchases on the
 * same days as Purchase in the Financial Overview; what was sent back shows on
 * the order it came from.
 */
export async function purchaseReport(
  owner: Owner,
  range: { startDate: string; endDate: string },
): Promise<PurchaseReportRow[]> {
  const from = new Date(`${range.startDate}T00:00:00.000+06:00`);
  const to = new Date(`${range.endDate}T23:59:59.999+06:00`);
  const [orders, manual] = await Promise.all([
    platformOrders(owner, from, to),
    manualPurchases(owner, from, to),
  ]);
  return [...orders, ...manual]
    .sort((a, b) => b.at.getTime() - a.at.getTime() || b.row.id - a.row.id)
    .map(({ row }) => row);
}

/** Orders from a wholesaler: what of each was delivered in the dates. */
async function platformOrders(
  owner: Owner,
  from: Date,
  to: Date,
): Promise<DatedRow[]> {
  const deliveredAt = sql`COALESCE(${invoice.deliveredAt}, ${invoice.createdAt})`;
  const rows = await db
    .select({
      id: invoice.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      total: invoice.grandTotal,
      discount: invoice.discountAmount,
      deliveredAt: invoice.deliveredAt,
      createdAt: invoice.createdAt,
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
        eq(invoice.deliveryStatus, "delivered"),
        sql`${deliveredAt} >= ${from.toISOString()}::timestamp`,
        sql`${deliveredAt} <= ${to.toISOString()}::timestamp`,
      ),
    );
  const returned = await settledReturns([
    ...new Set(rows.map((row) => row.orderId)),
  ]);
  const orders = new Map(rows.map((row) => [row.orderId, row]));
  return purchaseOrderFigures(
    rows.map((row) => ({
      orderId: row.orderId,
      at: row.deliveredAt ?? row.createdAt,
      total: Number(row.total) || 0,
      discount: Number(row.discount) || 0,
      returned: returned.get(row.id) ?? 0,
    })),
  ).flatMap(({ orderId, at, ...figures }) => {
    const found = orders.get(orderId);
    if (!found) return [];
    return [
      {
        at,
        row: {
          kind: "order" as const,
          id: orderId,
          number: found.orderNumber,
          day: dhakaDateString(at),
          supplierKey: `user:${found.supplierId}`,
          supplier: found.warehouseName || found.name || "Supplier",
          phone: found.phone,
          ...figures,
          net: reportNet(figures),
        },
      },
    ];
  });
}

/** Stock received from suppliers the owner added by hand. */
async function manualPurchases(
  owner: Owner,
  from: Date,
  to: Date,
): Promise<DatedRow[]> {
  const rows = await db
    .select({
      id: purchase.id,
      number: purchase.purchaseNumber,
      total: purchase.total,
      discount: purchase.discount,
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
        // A cancelled purchase is taken out of the books.
        eq(purchase.status, "received"),
        gte(purchase.receivedAt, from),
        lte(purchase.receivedAt, to),
      ),
    );
  return rows.flatMap((row) => {
    if (!row.receivedAt) return [];
    const discount = Number(row.discount) || 0;
    const figures = {
      amount: Math.round(((Number(row.total) || 0) + discount) * 100) / 100,
      discount,
      returned: 0,
    };
    return [
      {
        at: row.receivedAt,
        row: {
          kind: "manual" as const,
          id: row.id,
          number: row.number,
          day: dhakaDateString(row.receivedAt),
          supplierKey: `supplier:${row.supplierId}`,
          supplier: row.supplier,
          phone: row.phone,
          ...figures,
          net: reportNet(figures),
        },
      },
    ];
  });
}
