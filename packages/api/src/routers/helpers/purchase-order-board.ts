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
  isNotNull,
  isNull,
  lte,
  ne,
  not,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { buyerPaymentReference } from "./buyer-payment-reference";
import {
  CLOSED_PURCHASE_ORDER_STATUSES,
  isPurchaseOrderEdited,
  isPurchaseOrderPartiallyInvoiced,
  PURCHASE_ORDER_STAGE_STATUSES,
  type PurchaseOrderListStatus,
  purchaseOrderAwaitsEditApproval,
  purchaseOrderCancelStatus,
  purchaseOrderStage,
  purchaseOrderTracking,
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

function stageCondition(stage: PurchaseOrderListStatus): SQL {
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
    case "cancelled":
      return and(
        eq(order.status, "cancelled"),
        or(isNull(order.cancelKind), eq(order.cancelKind, "cancelled")),
      )!;
    case "cancel_order":
    case "rejected":
      return and(
        eq(order.status, "cancelled"),
        eq(order.cancelKind, stage),
      )!;
  }
}

/**
 * Whose purchase orders: a retailer's, or a wholesaler's orders to its own
 * suppliers (Supplier Purchases, wholesaler-to-wholesaler B2B orders).
 */
export type PurchaseOrderBuyer = {
  userId: string;
  kind: "retailer" | "wholesaler";
};

function buyerOrders(buyer: PurchaseOrderBuyer) {
  return buyer.kind === "wholesaler"
    ? and(
        eq(order.userId, buyer.userId),
        eq(order.orderType, "b2b"),
        isNotNull(order.warehouseId),
      )!
    : eq(order.userId, buyer.userId);
}

/** The list keeps cancelled orders (client rules 2026-12-20). */
function listedPurchaseOrders(buyer: PurchaseOrderBuyer) {
  return and(buyerOrders(buyer), ne(order.status, "returned"))!;
}

function openPurchaseOrders(buyer: PurchaseOrderBuyer) {
  return and(
    buyerOrders(buyer),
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

function supplierName(warehouseId: string | null, names: Map<string, string>) {
  return warehouseId
    ? (names.get(warehouseId) ?? "Unknown supplier")
    : "Bikalpo";
}

export type PurchaseOrderListInput = {
  search?: string;
  stage?: PurchaseOrderListStatus;
  supplier?: string;
  dateFrom?: string;
  dateTo?: string;
  page: number;
  limit: number;
};

export async function listPurchaseOrders(
  buyer: PurchaseOrderBuyer,
  input: PurchaseOrderListInput,
) {
  const { page, limit } = input;
  const conditions: SQL[] = [listedPurchaseOrders(buyer)];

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
    const [productMatches, invoiceMatches, supplierMatches] = await Promise.all(
      [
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
      ],
    );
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
        cancelKind: order.cancelKind,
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
      .where(openPurchaseOrders(buyer)),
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
      stage: (purchaseOrderCancelStatus(row.status, row.cancelKind) ??
        purchaseOrderStage(row.status, invoicesByOrder.get(row.id)) ??
        "submitted") as PurchaseOrderListStatus,
      edited: isPurchaseOrderEdited(row),
      partial: isPurchaseOrderPartiallyInvoiced(row.status),
      createdAt: row.createdAt,
    })),
    suppliers: [
      ...ids
        .map((id) => ({
          value: id,
          label: names.get(id) ?? "Unknown supplier",
        }))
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
    // The last 12 months, this one included, not the calendar year
    // (client 2026-12-08). The previous period is the 12 months before.
    return {
      start: new Date(year, month - 11, 1),
      previousStart: new Date(year, month - 23, 1),
      buckets: Array.from({ length: 12 }, (_, index) => {
        const start = new Date(year, month - 11 + index, 1);
        return {
          label: `${MONTHS[start.getMonth()]} '${String(start.getFullYear()).slice(-2)}`,
          start,
          end: new Date(year, month - 10 + index, 1),
        };
      }),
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
  buyer: PurchaseOrderBuyer,
  period: PurchaseOverviewPeriod,
  now = new Date(),
) {
  const { start, previousStart, buckets } = overviewPeriods(period, now);
  const open = openPurchaseOrders(buyer);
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
      .where(and(buyerOrders(buyer), notDelivered)),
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
  const sum = (
    list: typeof rows,
    pick: (row: (typeof rows)[number]) => number,
  ) => list.reduce((total, row) => total + pick(row), 0);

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
      dueChangePercent: percentChange(
        due,
        sum(previous, (row) => row.due),
      ),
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

type SummaryOrder = Parameters<typeof purchaseOrderTracking>[0] & {
  id: number;
  status: string;
  cancelKind?: string | null;
  warehouseId: string | null;
  orderSource?: string | null;
  total: string | number;
  paidAmount?: string | number | null;
  returnAmount?: string | number | null;
  shippingArea?: string | null;
  shippingCity?: string | null;
};

type SummaryInvoice = {
  id: number;
  invoiceNumber: string;
  invoiceType: string | null;
  grandTotal: string | number;
  paidAmount: string | number | null;
  returnAmount: string | number | null;
  createdAt: Date | string;
  deliveryStatus: string | null;
  cancelKind?: string | null;
  deliveredAt?: Date | string | null;
  receivedAt?: Date | string | null;
  items: SummaryInvoiceLine[];
};

/** Invoice lines; the retailer may load only ids, so the rest is optional. */
type SummaryInvoiceLine = {
  id: number;
  productName?: string | null;
  quantity?: number | null;
  quantityUnit?: string | null;
  unitPrice?: string | number | null;
  lineTotal?: string | number | null;
};

/**
 * The client's Purchase Order Details (2026-12), the same for a retailer and
 * a wholesaler: status, tracking, payment summary and the order's invoices.
 * A wholesaler receives each delivered invoice (shipment) on its own.
 */
export async function purchaseOrderSummary(
  result: SummaryOrder,
  invoices: SummaryInvoice[],
  options: { receiveByShipment: boolean },
) {
  const poInvoices = purchaseOrderInvoices(result.warehouseId, invoices);
  const total = Number(result.total) || 0;
  const fromInvoices = poInvoices.length > 0;
  const paid = fromInvoices
    ? poInvoices.reduce((sum, inv) => sum + Number(inv.paidAmount || 0), 0)
    : Number(result.paidAmount) || 0;
  const returned = fromInvoices
    ? poInvoices.reduce((sum, inv) => sum + Number(inv.returnAmount || 0), 0)
    : Number(result.returnAmount) || 0;
  const location =
    [result.shippingArea, result.shippingCity].filter(Boolean).join(", ") ||
    "—";

  return {
    stage: (purchaseOrderCancelStatus(result.status, result.cancelKind) ??
      purchaseOrderStage(result.status, invoices)) as PurchaseOrderListStatus | null,
    edited: isPurchaseOrderEdited(result),
    partial: isPurchaseOrderPartiallyInvoiced(result.status),
    awaitingEditApproval: purchaseOrderAwaitsEditApproval(result),
    orderRef: await purchaseOrderEstimateNumber(result.id),
    source: purchaseOrderSourceLabel(result.orderSource),
    tracking: purchaseOrderTracking(result, invoices),
    payment: {
      total,
      paid,
      /** What the buyer typed beside Pay now at checkout. */
      reference: await buyerPaymentReference(result.id),
      // A cancelled order owes nothing (client rules 2026-12-20).
      due:
        result.status === "cancelled"
          ? 0
          : Math.max(0, total - paid - returned),
      returned,
    },
    invoices: poInvoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      location,
      items: inv.items.length,
      amount: Number(inv.grandTotal) || 0,
      createdAt: inv.createdAt,
      // Opened from the invoice list's view icon (client 2026-12-09).
      lines: inv.items.map((line) => ({
        id: line.id,
        productName: line.productName ?? "",
        quantity: Number(line.quantity) || 0,
        quantityUnit: line.quantityUnit ?? null,
        unitPrice: Number(line.unitPrice) || 0,
        lineTotal: Number(line.lineTotal) || 0,
      })),
      stage:
        inv.deliveryStatus === "delivered"
          ? ("delivered" as const)
          : inv.deliveryStatus === "returned"
            ? // Cancel Invoice when the seller cancelled only this invoice,
              // Cancel Order when the whole order was cancelled (client rules
              // case 4). Older rows: by the order's status.
              inv.cancelKind === "cancel_invoice" ||
              (!inv.cancelKind && result.status !== "cancelled")
              ? ("cancel_invoice" as const)
              : ("returned" as const)
            : inv.deliveryStatus === "out_for_delivery"
              ? ("delivering" as const)
              : ("invoiced" as const),
      received: !!inv.receivedAt,
      canReceive:
        options.receiveByShipment &&
        inv.deliveryStatus === "delivered" &&
        !inv.receivedAt,
    })),
  };
}
