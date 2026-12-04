import { db } from "@bikalpo-project/db";
import {
  estimate,
  invoice,
  order,
  orderItem,
  user,
} from "@bikalpo-project/db/schema";
import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  not,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import {
  CLOSED_PURCHASE_ORDER_STATUSES,
  isPurchaseOrderEdited,
  PURCHASE_ORDER_STAGE_STATUSES,
  type PurchaseOrderStage,
  purchaseOrderStage,
} from "./purchase-order-stage";

/**
 * The retailer's Purchase Orders page (client document, 2026-12): one row per
 * order, the Purchase Performance Overview and the Last Order Status.
 */

const ADMIN_SUPPLIER = "admin";

type InvoiceLike = { invoiceType: string | null };

/**
 * The invoices that are POs of an order. A wholesaler's later dispatches are
 * invoices of their own; on Admin orders a split only breaks the main invoice
 * into deliveries, so there only the main invoice counts.
 */
export function purchaseOrderInvoices<I extends InvoiceLike>(
  warehouseId: string | null,
  invoices: I[],
) {
  return warehouseId
    ? invoices
    : invoices.filter((inv) => inv.invoiceType === "main");
}

// Raw names: Drizzle leaves the table off columns of a one-table query,
// which would point these subqueries at their own table.
const movingInvoice = sql`exists (select 1 from "invoice" as po_inv where po_inv."order_id" = "order"."id" and po_inv."delivery_status" in ('out_for_delivery', 'delivered'))`;

function stageCondition(stage: PurchaseOrderStage): SQL {
  const invoiced = inArray(order.status, [
    ...PURCHASE_ORDER_STAGE_STATUSES.invoiced,
  ]);
  switch (stage) {
    case "submitted":
      return eq(order.status, "pending");
    case "accepted":
      return inArray(order.status, [...PURCHASE_ORDER_STAGE_STATUSES.accepted]);
    case "invoiced":
      return and(invoiced, not(movingInvoice))!;
    case "delivering":
      return or(eq(order.status, "processing"), and(invoiced, movingInvoice))!;
    case "delivered":
      return eq(order.status, "delivered");
  }
}

function openPurchaseOrders(userId: string) {
  return and(
    eq(order.userId, userId),
    notInArray(order.status, [...CLOSED_PURCHASE_ORDER_STATUSES]),
  )!;
}

async function supplierNames(ids: string[]) {
  const names = new Map<string, string>();
  if (ids.length === 0) return names;
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      shopName: user.shopName,
      warehouseName: user.warehouseName,
    })
    .from(user)
    .where(inArray(user.id, ids));
  for (const row of rows) {
    names.set(row.id, row.warehouseName || row.shopName || row.name);
  }
  return names;
}

function supplierName(
  warehouseId: string | null,
  names: Map<string, string>,
) {
  return warehouseId ? (names.get(warehouseId) ?? "Unknown supplier") : "Bikalpo";
}

export type PurchaseOrderListInput = {
  search?: string;
  stage?: PurchaseOrderStage;
  supplier?: string;
  dateFrom?: string;
  dateTo?: string;
  page: number;
  limit: number;
};

export async function listPurchaseOrders(
  userId: string,
  input: PurchaseOrderListInput,
) {
  const { page, limit } = input;
  const conditions: SQL[] = [openPurchaseOrders(userId)];

  if (input.stage) conditions.push(stageCondition(input.stage));
  if (input.supplier === ADMIN_SUPPLIER) {
    conditions.push(isNull(order.warehouseId));
  } else if (input.supplier) {
    conditions.push(eq(order.warehouseId, input.supplier));
  }
  if (input.dateFrom) {
    conditions.push(gte(order.createdAt, new Date(input.dateFrom)));
  }
  if (input.dateTo) {
    const to = new Date(input.dateTo);
    to.setHours(23, 59, 59, 999);
    conditions.push(lte(order.createdAt, to));
  }

  const search = input.search?.trim();
  if (search) {
    const pattern = `%${search}%`;
    const [productMatches, invoiceMatches, supplierMatches] = await Promise.all([
      db
        .select({ orderId: orderItem.orderId })
        .from(orderItem)
        .where(ilike(orderItem.productName, pattern)),
      db
        .select({ orderId: invoice.orderId })
        .from(invoice)
        .where(ilike(invoice.invoiceNumber, pattern)),
      db
        .select({ id: user.id })
        .from(user)
        .where(
          or(
            ilike(user.name, pattern),
            ilike(user.shopName, pattern),
            ilike(user.warehouseName, pattern),
          ),
        ),
    ]);
    const orderIds = [...productMatches, ...invoiceMatches].map(
      (row) => row.orderId,
    );
    const matches: SQL[] = [ilike(order.orderNumber, pattern)];
    if (orderIds.length > 0) matches.push(inArray(order.id, orderIds));
    if (supplierMatches.length > 0) {
      matches.push(
        inArray(
          order.warehouseId,
          supplierMatches.map((row) => row.id),
        ),
      );
    }
    if ("bikalpo".includes(search.toLowerCase())) {
      matches.push(isNull(order.warehouseId));
    }
    conditions.push(or(...matches)!);
  }

  const where = and(...conditions);
  const [orders, [{ total } = { total: 0 }], supplierIds] = await Promise.all([
    db
      .select({
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        total: order.total,
        warehouseId: order.warehouseId,
        createdAt: order.createdAt,
        modifiedByWarehouseAt: order.modifiedByWarehouseAt,
        modificationRejectedAt: order.modificationRejectedAt,
        items: sql<number>`(select count(*)::int from "order_item" as po_item where po_item."order_id" = "order"."id")`,
      })
      .from(order)
      .where(where)
      .orderBy(desc(order.createdAt), desc(order.id))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(order).where(where),
    db
      .selectDistinct({ warehouseId: order.warehouseId })
      .from(order)
      .where(openPurchaseOrders(userId)),
  ]);

  const orderIds = orders.map((row) => row.id);
  const invoices =
    orderIds.length > 0
      ? await db
          .select({
            orderId: invoice.orderId,
            deliveryStatus: invoice.deliveryStatus,
          })
          .from(invoice)
          .where(inArray(invoice.orderId, orderIds))
      : [];
  const invoicesByOrder = Map.groupBy(invoices, (inv) => inv.orderId);

  const ids = supplierIds
    .map((row) => row.warehouseId)
    .filter((id): id is string => !!id);
  const names = await supplierNames(ids);

  return {
    orders: orders.map((row) => ({
      id: row.id,
      poId: row.orderNumber,
      supplier: supplierName(row.warehouseId, names),
      items: Number(row.items) || 0,
      amount: Number(row.total) || 0,
      stage:
        purchaseOrderStage(row.status, invoicesByOrder.get(row.id)) ??
        "submitted",
      edited: isPurchaseOrderEdited(row),
      createdAt: row.createdAt,
    })),
    suppliers: [
      ...ids
        .map((id) => ({ value: id, label: names.get(id) ?? "Unknown supplier" }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      ...(supplierIds.some((row) => !row.warehouseId)
        ? [{ value: ADMIN_SUPPLIER, label: "Bikalpo" }]
        : []),
    ],
    pagination: {
      page,
      limit,
      totalCount: total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export type PurchaseOverviewPeriod = "month" | "year";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Start of this period and of the one before, and the chart's buckets. */
export function overviewPeriods(period: PurchaseOverviewPeriod, now: Date) {
  const year = now.getFullYear();
  const month = now.getMonth();
  if (period === "year") {
    return {
      start: new Date(year, 0, 1),
      previousStart: new Date(year - 1, 0, 1),
      buckets: MONTHS.slice(0, month + 1).map((label, index) => ({
        label,
        start: new Date(year, index, 1),
        end: new Date(year, index + 1, 1),
      })),
    };
  }
  const monthLabel = MONTHS[month];
  return {
    start: new Date(year, month, 1),
    previousStart: new Date(year, month - 1, 1),
    buckets: Array.from({ length: now.getDate() }, (_, index) => ({
      label: `${monthLabel}-${String(index + 1).padStart(2, "0")}`,
      start: new Date(year, month, index + 1),
      end: new Date(year, month, index + 2),
    })),
  };
}

function percentChange(current: number, previous: number) {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export async function purchaseOverview(
  userId: string,
  period: PurchaseOverviewPeriod,
  now = new Date(),
) {
  const { start, previousStart, buckets } = overviewPeriods(period, now);
  const open = openPurchaseOrders(userId);
  const notDelivered = notInArray(order.status, [
    ...CLOSED_PURCHASE_ORDER_STATUSES,
    "delivered",
  ]);
  const beforeInvoice = inArray(order.status, [
    ...PURCHASE_ORDER_STAGE_STATUSES.submitted,
    ...PURCHASE_ORDER_STAGE_STATUSES.accepted,
  ]);

  const [orders, [pending], [lastOrder]] = await Promise.all([
    db.query.order.findMany({
      where: and(open, gte(order.createdAt, previousStart)),
      columns: {
        id: true,
        status: true,
        total: true,
        warehouseId: true,
        createdAt: true,
      },
    }),
    db
      .select({
        orders: count(),
        advance: sql<string>`coalesce(sum(${order.paidAmount}) filter (where ${beforeInvoice}), 0)`,
      })
      .from(order)
      .where(and(eq(order.userId, userId), notDelivered)),
    db
      .select({
        id: order.id,
        orderNumber: order.orderNumber,
        total: order.total,
        status: order.status,
      })
      .from(order)
      .where(open)
      .orderBy(desc(order.createdAt), desc(order.id))
      .limit(1),
  ]);

  const orderIds = orders.map((row) => row.id);
  const allInvoices =
    orderIds.length > 0
      ? await db
          .select({
            orderId: invoice.orderId,
            invoiceType: invoice.invoiceType,
            dueAmount: invoice.dueAmount,
            deliveryStatus: invoice.deliveryStatus,
          })
          .from(invoice)
          .where(inArray(invoice.orderId, orderIds))
      : [];
  const invoicesByOrder = Map.groupBy(allInvoices, (inv) => inv.orderId);

  const rows = orders.map((row) => {
    const orderInvoices = invoicesByOrder.get(row.id) ?? [];
    const invoices = purchaseOrderInvoices(row.warehouseId, orderInvoices);
    return {
      createdAt: row.createdAt,
      total: Number(row.total) || 0,
      due: invoices.reduce((sum, inv) => sum + Number(inv.dueAmount || 0), 0),
      delivered: purchaseOrderStage(row.status, orderInvoices) === "delivered",
    };
  });
  const current = rows.filter((row) => row.createdAt >= start);
  const previous = rows.filter((row) => row.createdAt < start);
  const sum = (list: typeof rows, pick: (row: (typeof rows)[number]) => number) =>
    list.reduce((total, row) => total + pick(row), 0);

  const due = sum(current, (row) => row.due);
  const lastOrderInvoices = lastOrder
    ? await db
        .select({ deliveryStatus: invoice.deliveryStatus })
        .from(invoice)
        .where(eq(invoice.orderId, lastOrder.id))
    : [];

  return {
    period,
    kpi: {
      totalPurchaseValue: sum(current, (row) => row.total),
      due,
      dueChangePercent: percentChange(due, sum(previous, (row) => row.due)),
      purchaseOrders: current.length,
      pendingOrders: pending?.orders ?? 0,
      advance: Number(pending?.advance) || 0,
    },
    trend: buckets.map((bucket) => {
      const inBucket = current.filter(
        (row) => row.createdAt >= bucket.start && row.createdAt < bucket.end,
      );
      const open = inBucket.filter((row) => !row.delivered);
      return {
        date: bucket.label,
        value: sum(inBucket, (row) => row.total),
        pending: sum(open, (row) => row.total),
        pendingOrders: open.length,
      };
    }),
    lastOrder: lastOrder
      ? {
          id: lastOrder.id,
          poId: lastOrder.orderNumber,
          amount: Number(lastOrder.total) || 0,
          stage:
            purchaseOrderStage(lastOrder.status, lastOrderInvoices) ??
            "submitted",
        }
      : null,
  };
}

const SOURCE_LABELS: Record<string, string> = {
  direct: "Direct",
  salesman: "Salesman",
  estimate: "Estimate",
  pre_order: "Pre-order",
};

export function purchaseOrderSourceLabel(source: string | null | undefined) {
  return SOURCE_LABELS[source ?? ""] ?? "Direct";
}

/** The estimate an order was converted from, shown as its Order Ref. */
export async function purchaseOrderEstimateNumber(orderId: number) {
  const [row] = await db
    .select({ estimateNumber: estimate.estimateNumber })
    .from(estimate)
    .where(eq(estimate.convertedOrderId, orderId))
    .limit(1);
  return row?.estimateNumber ?? null;
}
