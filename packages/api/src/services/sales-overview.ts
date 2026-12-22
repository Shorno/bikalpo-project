import { db } from "@bikalpo-project/db";
import { invoice, order, warehousePosSale } from "@bikalpo-project/db/schema";
import { and, count, eq, gte, inArray, ne, notInArray, sql } from "drizzle-orm";
import {
  type OverviewPeriod,
  overviewFigures,
  overviewPeriods,
} from "../routers/helpers/performance-overview";
import {
  CLOSED_PURCHASE_ORDER_STATUSES,
  PURCHASE_ORDER_STAGE_STATUSES,
} from "../routers/helpers/purchase-order-stage";
import { invoiceBalances } from "./invoice-balance";
import type { SaleOwner } from "./sale-detail";

/**
 * The Overview card of the Sales page (client 2026-12-23): the Purchase
 * Orders overview from the seller's side. A sale is a customer order or a
 * POS sale; cancelled and returned ones are left out.
 */
export async function salesOverview(
  owner: SaleOwner,
  period: OverviewPeriod,
  now = new Date(),
) {
  const periods = overviewPeriods(period, now);
  const sellerOrders =
    owner.kind === "warehouse"
      ? and(eq(order.warehouseId, owner.id), eq(order.orderType, "b2b"))
      : and(eq(order.shopId, owner.id), eq(order.orderType, "b2c"));
  const open = and(
    sellerOrders,
    notInArray(order.status, [...CLOSED_PURCHASE_ORDER_STATUSES]),
  );
  const beforeInvoice = inArray(order.status, [
    ...PURCHASE_ORDER_STAGE_STATUSES.submitted,
    ...PURCHASE_ORDER_STAGE_STATUSES.accepted,
  ]);

  const [orders, posSales, [pending]] = await Promise.all([
    db
      .select({
        id: order.id,
        status: order.status,
        total: order.total,
        createdAt: order.createdAt,
      })
      .from(order)
      .where(and(open, gte(order.createdAt, periods.previousStart))),
    db
      .select({
        total: warehousePosSale.total,
        due: warehousePosSale.due,
        createdAt: warehousePosSale.createdAt,
      })
      .from(warehousePosSale)
      .where(
        and(
          eq(
            owner.kind === "warehouse"
              ? warehousePosSale.warehouseId
              : warehousePosSale.shopId,
            owner.id,
          ),
          ne(warehousePosSale.status, "cancelled"),
          gte(warehousePosSale.createdAt, periods.previousStart),
        ),
      ),
    // Every order still to be delivered, whenever it was placed. Advance is
    // what customers paid on orders that have no invoice yet.
    db
      .select({
        orders: count(),
        advance: sql<string>`coalesce(sum(${order.paidAmount}) filter (where ${beforeInvoice}), 0)`,
      })
      .from(order)
      .where(and(open, ne(order.status, "delivered"))),
  ]);

  const orderIds = orders.map((row) => row.id);
  const [invoices, balances] = await Promise.all([
    orderIds.length > 0
      ? db
          .select({ id: invoice.id, orderId: invoice.orderId })
          .from(invoice)
          .where(inArray(invoice.orderId, orderIds))
      : [],
    invoiceBalances(orderIds),
  ]);
  const dueByOrder = new Map<number, number>();
  for (const row of invoices) {
    dueByOrder.set(
      row.orderId,
      (dueByOrder.get(row.orderId) ?? 0) + (balances.get(row.id)?.due ?? 0),
    );
  }

  const {
    value,
    count: sales,
    due,
    dueChangePercent,
    trend,
  } = overviewFigures(
    [
      ...orders.map((row) => ({
        createdAt: row.createdAt,
        total: Number(row.total) || 0,
        due: dueByOrder.get(row.id) ?? 0,
        delivered: row.status === "delivered",
      })),
      ...posSales.map((row) => ({
        createdAt: row.createdAt,
        total: Number(row.total) || 0,
        due: Number(row.due) || 0,
        // Handed over at the counter.
        delivered: true,
      })),
    ],
    periods,
  );

  return {
    period,
    kpi: {
      totalSalesValue: value,
      due,
      dueChangePercent,
      salesOrders: sales,
      pendingOrders: pending?.orders ?? 0,
      advance: Number(pending?.advance) || 0,
    },
    trend,
  };
}
