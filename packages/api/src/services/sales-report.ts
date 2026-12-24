import { db } from "@bikalpo-project/db";
import {
  invoice,
  order,
  orderReturn,
  user,
  warehousePosCustomer,
  warehousePosSale,
} from "@bikalpo-project/db/schema";
import { and, eq, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { dhakaDateString } from "../utils/date";
import {
  returnsByInvoice,
  type SalesReportRow,
  salesReportNet,
} from "./sales-report-figures";

type Owner = { ownerId: string; ownerType: "shop" | "warehouse" };

/**
 * Reports > Sales Report (client's CONSUMER document, user 2026-12-24): every
 * delivered invoice and POS sale of the dates, the newest first. The same
 * sales on the same days as Income in the Financial Overview; what was
 * returned shows on the invoice it came from.
 */
export async function salesReport(
  owner: Owner,
  range: { startDate: string; endDate: string },
): Promise<SalesReportRow[]> {
  const from = new Date(`${range.startDate}T00:00:00.000+06:00`);
  const to = new Date(`${range.endDate}T23:59:59.999+06:00`);
  const [invoices, posSales] = await Promise.all([
    deliveredInvoices(owner, from, to),
    completedPosSales(owner, from, to),
  ]);
  return [...invoices, ...posSales]
    .sort((a, b) => b.at.getTime() - a.at.getTime() || b.row.id - a.row.id)
    .map(({ row }) => row);
}

type DatedRow = { at: Date; row: SalesReportRow };

async function deliveredInvoices(
  owner: Owner,
  from: Date,
  to: Date,
): Promise<DatedRow[]> {
  const isShop = owner.ownerType === "shop";
  const deliveredAt = sql`COALESCE(${invoice.deliveredAt}, ${invoice.createdAt})`;
  const rows = await db
    .select({
      id: invoice.id,
      orderId: invoice.orderId,
      invoiceNumber: invoice.invoiceNumber,
      total: invoice.grandTotal,
      discount: invoice.discountAmount,
      deliveredAt: invoice.deliveredAt,
      createdAt: invoice.createdAt,
      userId: order.userId,
      shippingName: order.shippingName,
      shippingPhone: order.shippingPhone,
      name: user.name,
      phone: user.phoneNumber,
      shopName: user.shopName,
      warehouseName: user.warehouseName,
    })
    .from(invoice)
    .innerJoin(order, eq(invoice.orderId, order.id))
    .leftJoin(user, eq(order.userId, user.id))
    .where(
      and(
        // A shop sells on consumer orders only: on a b2b order it is the buyer.
        isShop
          ? and(eq(order.shopId, owner.ownerId), eq(order.orderType, "b2c"))
          : and(
              eq(order.warehouseId, owner.ownerId),
              eq(order.orderType, "b2b"),
            ),
        eq(invoice.deliveryStatus, "delivered"),
        sql`${deliveredAt} >= ${from.toISOString()}::timestamp`,
        sql`${deliveredAt} <= ${to.toISOString()}::timestamp`,
      ),
    );
  const returned = await settledReturns([
    ...new Set(rows.map((row) => row.orderId)),
  ]);

  return rows.map((row) => {
    const at = row.deliveredAt ?? row.createdAt;
    const discount = Number(row.discount) || 0;
    const figures = {
      amount: Math.round((Number(row.total) + discount) * 100) / 100,
      discount,
      returned: returned.get(row.id) ?? 0,
    };
    // Named as on the Sales page.
    const customer = isShop
      ? row.shippingName || row.name
      : row.warehouseName || row.shopName || row.name || row.shippingName;
    return {
      at,
      row: {
        kind: "invoice",
        id: row.id,
        invoiceNumber: row.invoiceNumber,
        day: dhakaDateString(at),
        customerKey: `user:${row.userId}`,
        customer: customer || "Customer",
        phone:
          (isShop
            ? row.shippingPhone || row.phone
            : row.phone || row.shippingPhone) || null,
        ...figures,
        net: salesReportNet(figures),
      },
    };
  });
}

/** Settled returns of these orders, on the delivered invoices they are for. */
export async function settledReturns(orderIds: number[]) {
  if (orderIds.length === 0) return new Map<number, number>();
  const [invoices, returns] = await Promise.all([
    // Every delivered invoice of the orders, in the dates or not.
    db
      .select({
        id: invoice.id,
        orderId: invoice.orderId,
        total: invoice.grandTotal,
      })
      .from(invoice)
      .where(
        and(
          inArray(invoice.orderId, orderIds),
          eq(invoice.deliveryStatus, "delivered"),
        ),
      ),
    db
      .select({
        orderId: orderReturn.orderId,
        invoiceId: orderReturn.invoiceId,
        amount: orderReturn.settlementAmount,
      })
      .from(orderReturn)
      .where(
        and(
          inArray(orderReturn.orderId, orderIds),
          isNotNull(orderReturn.settlement),
          isNotNull(orderReturn.collectedAt),
        ),
      ),
  ]);
  return returnsByInvoice(
    invoices.map((row) => ({ ...row, total: Number(row.total) || 0 })),
    returns.map((row) => ({ ...row, amount: Number(row.amount) || 0 })),
  );
}

async function completedPosSales(
  owner: Owner,
  from: Date,
  to: Date,
): Promise<DatedRow[]> {
  const rows = await db
    .select({
      id: warehousePosSale.id,
      invoiceNo: warehousePosSale.invoiceNo,
      total: warehousePosSale.total,
      discount: warehousePosSale.discount,
      createdAt: warehousePosSale.createdAt,
      customerId: warehousePosSale.customerId,
      customerName: warehousePosSale.customerName,
      customerPhone: warehousePosSale.customerPhone,
      linkedUserId: warehousePosCustomer.linkedUserId,
    })
    .from(warehousePosSale)
    .leftJoin(
      warehousePosCustomer,
      eq(warehousePosSale.customerId, warehousePosCustomer.id),
    )
    .where(
      and(
        eq(
          owner.ownerType === "shop"
            ? warehousePosSale.shopId
            : warehousePosSale.warehouseId,
          owner.ownerId,
        ),
        eq(warehousePosSale.status, "completed"),
        gte(warehousePosSale.createdAt, from),
        lte(warehousePosSale.createdAt, to),
      ),
    );
  return rows.map((row) => {
    const discount = Number(row.discount) || 0;
    const figures = {
      amount: Math.round((Number(row.total) + discount) * 100) / 100,
      discount,
      // A POS sale is voided, not returned.
      returned: 0,
    };
    return {
      at: row.createdAt,
      row: {
        kind: "pos",
        id: row.id,
        invoiceNumber: row.invoiceNo,
        day: dhakaDateString(row.createdAt),
        customerKey: row.linkedUserId
          ? `user:${row.linkedUserId}`
          : row.customerId
            ? `pos:${row.customerId}`
            : `name:${row.customerName}`,
        customer: row.customerName,
        phone: row.customerPhone,
        ...figures,
        net: salesReportNet(figures),
      },
    };
  });
}
