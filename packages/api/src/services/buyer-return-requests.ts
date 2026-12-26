import { db } from "@bikalpo-project/db";
import {
  inventory,
  invoice,
  order,
  orderItem,
  orderReturn,
  type ReturnItem,
  user,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  type SQL,
  sql,
} from "drizzle-orm";
import {
  orderLineProductCode,
  orderLineSize,
} from "../routers/helpers/product-codes";
import { returnExchangeEmpties } from "../routers/helpers/empty-pack-stock";
import { dhakaDateString } from "../utils/date";
import {
  allocateReturnSettlement,
  computeInvoiceLineLeft,
  invoiceIdsLeftToReturn,
} from "./buyer-return-qty";
import { bookPurchaseReturn } from "./order-purchase-accounting";
import { bookSaleReturn } from "./order-sale-accounting";
import { BUYER_CANCELLED_NOTE, returnNumber } from "./owner-returns";
import { appendPurchaseInventoryMovement } from "./purchase-history";

/**
 * Retailer → wholesaler return requests (client 2026-12-20, rules case 5).
 * A return is made from a delivered invoice, from an order (all its
 * delivered invoices) or with no reference (anything bought from that
 * supplier, at the last purchase price). Accept and Collect are separate;
 * stock moves on Collect. Settling (Refund or Adjust) takes the amount off
 * what is still due, oldest invoice first, and the rest is owed back.
 */

export const BUYER_RETURN_REASONS = [
  "damaged",
  "wrong_item",
  "expired",
  "other",
] as const;

export type BuyerReturnReason = (typeof BUYER_RETURN_REASONS)[number];

export { computeLineReturnableQty } from "./buyer-return-qty";

const OPEN_STATUSES = ["draft", "pending", "approved"] as const;

export function formatReturnReason(reason: string) {
  return reason
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

export type ReturnSource =
  | { kind: "invoice"; invoiceId: number }
  | { kind: "order"; orderId: number }
  | { kind: "none"; supplierId: string };

type ReturnableLine = {
  orderItemId: number;
  productId: number;
  productName: string;
  variantId: number | null;
  productCode: string | null;
  variantLabel: string;
  /** Shown as "Ordered" on the form: what can still be returned. */
  orderedQty: number;
  returnableQty: number;
  unitPrice: string;
};

export type BuyerReturnCatalog = {
  kind: ReturnSource["kind"];
  invoiceId: number | null;
  invoiceNumber: string | null;
  orderId: number | null;
  orderNumber: string | null;
  supplierId: string;
  date: Date;
  supplier: { name: string; phone: string | null };
  lines: ReturnableLine[];
};

type CatalogResult = BuyerReturnCatalog & {
  /** Order the return row hangs on (latest one for a no-reference return). */
  anchorOrderId: number;
  /** Product key per order line, to match a no-reference return's lines. */
  itemKeys: Map<number, string>;
};

const lineProductWith = {
  columns: { id: true },
  with: {
    coreProduct: { columns: { catalogCode: true } },
    variantPrices: {
      columns: { variantOptionId: true, brandId: true, saleTypePrices: true },
    },
  },
} as const;

const lineVariantWith = {
  columns: {
    unitLabel: true,
    brandId: true,
    exchangeEnabled: true,
    sourceVariantOptionId: true,
  },
  with: { sourceVariantOption: true },
} as const;

function loadInvoicesWithLines(where: SQL | undefined) {
  return db.query.invoice.findMany({
    where,
    orderBy: [asc(invoice.createdAt), asc(invoice.id)],
    with: {
      items: {
        with: {
          orderItem: {
            columns: {
              id: true,
              orderId: true,
              variantId: true,
              targetVariantId: true,
              quantityUnit: true,
              cylinderSaleMode: true,
            },
            with: { product: lineProductWith, variant: lineVariantWith },
          },
          product: lineProductWith,
          variant: lineVariantWith,
        },
      },
      order: true,
    },
  });
}

type InvoiceWithLines = Awaited<
  ReturnType<typeof loadInvoicesWithLines>
>[number];
type InvoiceLine = InvoiceWithLines["items"][number];

function describeLine(line: InvoiceLine) {
  const orderLine = line.orderItem;
  if (!orderLine) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Invoice line is missing its order item",
    });
  }
  const codeLine = {
    cylinderSaleMode: orderLine.cylinderSaleMode,
    product: line.product ?? orderLine.product,
    variant: line.variant ?? orderLine.variant,
  };
  return {
    orderItemId: orderLine.id,
    productId: line.productId,
    productName: line.productName,
    variantId: orderLine.variantId,
    productCode: orderLineProductCode(codeLine),
    variantLabel: orderLineSize(codeLine as never) ?? "—",
    unitPrice: line.unitPrice,
    qty: Number(line.quantity) || 0,
    // Same product, unit and sale mode = one line on a no-reference return.
    key: [
      orderLine.targetVariantId ?? orderLine.variantId ?? line.productId,
      orderLine.quantityUnit ?? "",
      orderLine.cylinderSaleMode ?? "",
    ].join("|"),
  };
}

function deliveredInvoicesOf(orderIds: number[]) {
  if (orderIds.length === 0) return Promise.resolve([]);
  return loadInvoicesWithLines(
    and(
      inArray(invoice.orderId, orderIds),
      eq(invoice.deliveryStatus, "delivered"),
    ),
  );
}

async function buyerOrderIdsFrom(buyerId: string, supplierId: string) {
  const rows = await db.query.order.findMany({
    where: and(
      eq(order.userId, buyerId),
      eq(order.orderType, "b2b"),
      eq(order.warehouseId, supplierId),
    ),
    columns: { id: true },
  });
  return rows.map((row) => row.id);
}

/**
 * Units already in this buyer's returns (open or collected), per order line
 * and per invoice line. All suppliers when none is given.
 */
async function returnedQty(
  buyerId: string,
  supplierId?: string,
  skipReturnId?: number,
) {
  const rows = await db
    .select({ invoiceId: orderReturn.invoiceId, items: orderReturn.items })
    .from(orderReturn)
    .innerJoin(order, eq(order.id, orderReturn.orderId))
    .where(
      and(
        eq(order.userId, buyerId),
        supplierId ? eq(order.warehouseId, supplierId) : undefined,
        eq(order.orderType, "b2b"),
        eq(orderReturn.requestedByBuyer, true),
        inArray(orderReturn.status, [...OPEN_STATUSES, "collected"]),
        skipReturnId ? ne(orderReturn.id, skipReturnId) : undefined,
      ),
    );
  const byItem = new Map<number, number>();
  const byInvoiceItem = new Map<string, number>();
  for (const row of rows) {
    for (const item of row.items ?? []) {
      const qty = Number(item.quantity) || 0;
      byItem.set(item.orderItemId, (byItem.get(item.orderItemId) ?? 0) + qty);
      if (row.invoiceId) {
        const key = `${row.invoiceId}:${item.orderItemId}`;
        byInvoiceItem.set(key, (byInvoiceItem.get(key) ?? 0) + qty);
      }
    }
  }
  return { byItem, byInvoiceItem };
}

async function supplierInfo(supplierId: string) {
  const row = await db.query.user.findFirst({
    where: eq(user.id, supplierId),
    columns: { name: true, warehouseName: true, phoneNumber: true },
  });
  return {
    name: row?.warehouseName || row?.name || "Supplier",
    phone: row?.phoneNumber ?? null,
  };
}

function toLine(
  meta: ReturnType<typeof describeLine>,
  returnableQty: number,
): ReturnableLine {
  return {
    orderItemId: meta.orderItemId,
    productId: meta.productId,
    productName: meta.productName,
    variantId: meta.variantId,
    productCode: meta.productCode,
    variantLabel: meta.variantLabel,
    orderedQty: returnableQty,
    returnableQty,
    unitPrice: meta.unitPrice,
  };
}

/** Delivered quantity per order line across these invoices. */
function deliveredByItem(invoices: InvoiceWithLines[]) {
  const totals = new Map<number, number>();
  for (const inv of invoices) {
    for (const line of inv.items) {
      const meta = describeLine(line);
      totals.set(
        meta.orderItemId,
        (totals.get(meta.orderItemId) ?? 0) + meta.qty,
      );
    }
  }
  return totals;
}

async function loadBuyerOrder(buyerId: string, orderId: number) {
  const parent = await db.query.order.findFirst({
    where: eq(order.id, orderId),
  });
  if (
    !parent ||
    parent.userId !== buyerId ||
    parent.orderType !== "b2b" ||
    !parent.warehouseId
  ) {
    throw new ORPCError("NOT_FOUND", { message: "Order not found" });
  }
  return parent as typeof parent & { warehouseId: string };
}

async function invoiceCatalog(
  buyerId: string,
  invoiceId: number,
  skipReturnId?: number,
): Promise<CatalogResult> {
  const [row] = await loadInvoicesWithLines(eq(invoice.id, invoiceId));
  const parent = row?.order;
  if (
    !row ||
    !parent ||
    parent.userId !== buyerId ||
    parent.orderType !== "b2b" ||
    !parent.warehouseId
  ) {
    throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
  }
  if (row.deliveryStatus !== "delivered") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Only delivered invoices can be returned",
    });
  }
  const supplierId = parent.warehouseId;
  const delivered = deliveredByItem(await deliveredInvoicesOf([parent.id]));
  const returned = await returnedQty(buyerId, supplierId, skipReturnId);
  const lines = row.items.map((line) => {
    const meta = describeLine(line);
    return toLine(
      meta,
      computeInvoiceLineLeft({
        invoiceLineQty: meta.qty,
        returnedOnInvoice:
          returned.byInvoiceItem.get(`${row.id}:${meta.orderItemId}`) ?? 0,
        deliveredOnOrder: delivered.get(meta.orderItemId) ?? 0,
        returnedOnOrder: returned.byItem.get(meta.orderItemId) ?? 0,
      }),
    );
  });
  return {
    kind: "invoice",
    invoiceId: row.id,
    invoiceNumber: row.invoiceNumber,
    orderId: parent.id,
    orderNumber: parent.orderNumber,
    supplierId,
    date: row.createdAt,
    supplier: await supplierInfo(supplierId),
    lines,
    anchorOrderId: parent.id,
    itemKeys: new Map(),
  };
}

async function orderCatalog(
  buyerId: string,
  orderId: number,
  skipReturnId?: number,
): Promise<CatalogResult> {
  const parent = await loadBuyerOrder(buyerId, orderId);
  const invoices = await deliveredInvoicesOf([parent.id]);
  if (invoices.length === 0) {
    throw new ORPCError("BAD_REQUEST", {
      message: "This order has no delivered invoice yet",
    });
  }
  const returned = await returnedQty(buyerId, parent.warehouseId, skipReturnId);
  const grouped = new Map<number, ReturnType<typeof describeLine>>();
  for (const inv of invoices) {
    for (const line of inv.items) {
      const meta = describeLine(line);
      const seen = grouped.get(meta.orderItemId);
      grouped.set(
        meta.orderItemId,
        seen ? { ...seen, qty: seen.qty + meta.qty } : meta,
      );
    }
  }
  const lines = [...grouped.values()].map((meta) =>
    toLine(
      meta,
      Math.max(0, meta.qty - (returned.byItem.get(meta.orderItemId) ?? 0)),
    ),
  );
  return {
    kind: "order",
    invoiceId: null,
    invoiceNumber: null,
    orderId: parent.id,
    orderNumber: parent.orderNumber,
    supplierId: parent.warehouseId,
    date: parent.createdAt,
    supplier: await supplierInfo(parent.warehouseId),
    lines,
    anchorOrderId: parent.id,
    itemKeys: new Map(),
  };
}

async function noReferenceCatalog(
  buyerId: string,
  supplierId: string,
  skipReturnId?: number,
): Promise<CatalogResult> {
  const invoices = await deliveredInvoicesOf(
    await buyerOrderIdsFrom(buyerId, supplierId),
  );
  if (invoices.length === 0) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Nothing delivered from this supplier yet",
    });
  }
  const returned = await returnedQty(buyerId, supplierId, skipReturnId);
  // Invoices are oldest first, so the last line seen per product is the
  // latest purchase: its price and order line are used.
  const grouped = new Map<string, ReturnType<typeof describeLine>>();
  const itemKeys = new Map<number, string>();
  for (const inv of invoices) {
    for (const line of inv.items) {
      const meta = describeLine(line);
      itemKeys.set(meta.orderItemId, meta.key);
      const seen = grouped.get(meta.key);
      grouped.set(meta.key, { ...meta, qty: (seen?.qty ?? 0) + meta.qty });
    }
  }
  const returnedByKey = new Map<string, number>();
  for (const [itemId, qty] of returned.byItem) {
    const key = itemKeys.get(itemId);
    if (key) returnedByKey.set(key, (returnedByKey.get(key) ?? 0) + qty);
  }
  const lines = [...grouped.values()]
    .map((meta) =>
      toLine(meta, Math.max(0, meta.qty - (returnedByKey.get(meta.key) ?? 0))),
    )
    .sort((a, b) => a.productName.localeCompare(b.productName));
  return {
    kind: "none",
    invoiceId: null,
    invoiceNumber: null,
    orderId: null,
    orderNumber: null,
    supplierId,
    date: new Date(),
    supplier: await supplierInfo(supplierId),
    lines,
    anchorOrderId: invoices[invoices.length - 1]!.orderId,
    itemKeys,
  };
}

async function loadCatalog(input: {
  buyerId: string;
  source: ReturnSource;
  skipReturnId?: number;
}): Promise<CatalogResult> {
  const { buyerId, source, skipReturnId } = input;
  if (source.kind === "invoice") {
    return invoiceCatalog(buyerId, source.invoiceId, skipReturnId);
  }
  if (source.kind === "order") {
    return orderCatalog(buyerId, source.orderId, skipReturnId);
  }
  return noReferenceCatalog(buyerId, source.supplierId, skipReturnId);
}

function publicCatalog(catalog: CatalogResult): BuyerReturnCatalog {
  const { anchorOrderId: _anchor, itemKeys: _keys, ...rest } = catalog;
  return rest;
}

export async function getBuyerReturnCatalog(input: {
  buyerId: string;
  source: ReturnSource;
}) {
  return publicCatalog(await loadCatalog(input));
}

/** Kept for the old route: one invoice's returnable lines. */
export async function getBuyerReturnableInvoice(input: {
  buyerId: string;
  invoiceId: number;
}) {
  return getBuyerReturnCatalog({
    buyerId: input.buyerId,
    source: { kind: "invoice", invoiceId: input.invoiceId },
  });
}

/**
 * The catalog line a saved item belongs to. On a no-reference return the
 * product's latest order line can change after a new delivery, so it is
 * matched by product key as well.
 */
function catalogLineFor(catalog: CatalogResult, orderItemId: number) {
  const exact = catalog.lines.find((line) => line.orderItemId === orderItemId);
  if (exact || catalog.kind !== "none") return exact;
  const key = catalog.itemKeys.get(orderItemId);
  return key
    ? catalog.lines.find(
        (line) => catalog.itemKeys.get(line.orderItemId) === key,
      )
    : undefined;
}

function linesWithReturnQty(
  catalog: CatalogResult,
  items: ReturnItem[],
  onlyRequested: boolean,
) {
  const qty = new Map<number, number>();
  for (const item of items) {
    const line = catalogLineFor(catalog, item.orderItemId);
    if (line) {
      qty.set(
        line.orderItemId,
        (qty.get(line.orderItemId) ?? 0) + (Number(item.quantity) || 0),
      );
    }
  }
  return catalog.lines
    .map((line) => ({ ...line, returnQty: qty.get(line.orderItemId) ?? 0 }))
    .filter((line) => !onlyRequested || line.returnQty > 0);
}

function buildReturnItems(
  lines: Array<{ orderItemId: number; returnQty: number }>,
  catalog: CatalogResult,
  reason: string,
): ReturnItem[] {
  const items: ReturnItem[] = [];
  for (const line of lines) {
    if (line.returnQty <= 0) continue;
    const meta = catalogLineFor(catalog, line.orderItemId);
    if (!meta) {
      throw new ORPCError("BAD_REQUEST", { message: "Unknown order line" });
    }
    if (line.returnQty > meta.returnableQty) {
      throw new ORPCError("BAD_REQUEST", {
        message: `${meta.productName} can't return more than ${meta.returnableQty}`,
      });
    }
    items.push({
      orderItemId: meta.orderItemId,
      productId: meta.productId,
      productName: meta.productName,
      quantity: line.returnQty,
      unitPrice: meta.unitPrice,
      variantId: meta.variantId ?? undefined,
      productCode: meta.productCode,
      reason,
    });
  }
  if (items.length === 0) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Add a return quantity for at least one product",
    });
  }
  return items;
}

function subtotal(items: ReturnItem[]) {
  return roundMoney(
    items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * Number(item.quantity),
      0,
    ),
  );
}

/** Where a saved return came from. NULL reference_kind = invoice. */
function rowSource(row: {
  referenceKind: string | null;
  invoiceId: number | null;
  orderId: number;
  order: { warehouseId: string | null } | null;
}): ReturnSource {
  const kind = row.referenceKind ?? "invoice";
  if (kind === "order") return { kind: "order", orderId: row.orderId };
  if (kind === "none") {
    if (!row.order?.warehouseId) {
      throw new ORPCError("NOT_FOUND", { message: "Return not found" });
    }
    return { kind: "none", supplierId: row.order.warehouseId };
  }
  if (!row.invoiceId) {
    throw new ORPCError("BAD_REQUEST", { message: "Return has no invoice" });
  }
  return { kind: "invoice", invoiceId: row.invoiceId };
}

function sameSource(a: ReturnSource, b: ReturnSource) {
  if (a.kind === "invoice" && b.kind === "invoice") {
    return a.invoiceId === b.invoiceId;
  }
  if (a.kind === "order" && b.kind === "order") return a.orderId === b.orderId;
  if (a.kind === "none" && b.kind === "none") {
    return a.supplierId === b.supplierId;
  }
  return false;
}

/**
 * Delivered invoices, orders and suppliers a buyer can return against.
 * Invoices with nothing left to return are left out.
 */
export async function listBuyerReturnSources(buyerId: string) {
  const orders = await db.query.order.findMany({
    where: and(
      eq(order.userId, buyerId),
      eq(order.orderType, "b2b"),
      isNotNull(order.warehouseId),
    ),
    columns: {
      id: true,
      orderNumber: true,
      warehouseId: true,
      createdAt: true,
    },
    orderBy: [desc(order.createdAt)],
    limit: 300,
  });
  const orderIds = orders.map((row) => row.id);
  const deliveredRows = orderIds.length
    ? await db.query.invoice.findMany({
        where: and(
          inArray(invoice.orderId, orderIds),
          eq(invoice.deliveryStatus, "delivered"),
        ),
        columns: {
          id: true,
          orderId: true,
          invoiceNumber: true,
          grandTotal: true,
          createdAt: true,
        },
        with: { items: { columns: { orderItemId: true, quantity: true } } },
        orderBy: [desc(invoice.createdAt)],
      })
    : [];
  const leftToReturn = invoiceIdsLeftToReturn({
    invoices: deliveredRows,
    ...(await returnedQty(buyerId)),
  });
  const invoiceRows = deliveredRows.filter((row) => leftToReturn.has(row.id));
  const supplierIds = [
    ...new Set(
      orders
        .filter((row) => invoiceRows.some((inv) => inv.orderId === row.id))
        .map((row) => row.warehouseId as string),
    ),
  ];
  const suppliers = supplierIds.length
    ? await db.query.user.findMany({
        where: (table, { inArray: within }) => within(table.id, supplierIds),
        columns: { id: true, name: true, warehouseName: true },
      })
    : [];
  const supplierName = new Map(
    suppliers.map((row) => [row.id, row.warehouseName || row.name]),
  );
  const orderById = new Map(orders.map((row) => [row.id, row]));

  const deliveredTotal = new Map<number, number>();
  for (const inv of invoiceRows) {
    deliveredTotal.set(
      inv.orderId,
      (deliveredTotal.get(inv.orderId) ?? 0) + (Number(inv.grandTotal) || 0),
    );
  }

  return {
    invoices: invoiceRows.map((inv) => {
      const parent = orderById.get(inv.orderId)!;
      return {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        orderId: parent.id,
        orderNumber: parent.orderNumber,
        supplierId: parent.warehouseId ?? "",
        supplierName: supplierName.get(parent.warehouseId ?? "") ?? "Supplier",
        amount: Number(inv.grandTotal) || 0,
        createdAt: inv.createdAt,
      };
    }),
    orders: orders
      .filter((row) => deliveredTotal.has(row.id))
      .map((row) => ({
        orderId: row.id,
        orderNumber: row.orderNumber,
        supplierId: row.warehouseId ?? "",
        supplierName: supplierName.get(row.warehouseId ?? "") ?? "Supplier",
        amount: deliveredTotal.get(row.id) ?? 0,
        createdAt: row.createdAt,
      })),
    suppliers: supplierIds
      .map((id) => ({ supplierId: id, name: supplierName.get(id) ?? "Supplier" }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Kept for the old route. */
export async function listBuyerReturnableInvoices(buyerId: string) {
  return (await listBuyerReturnSources(buyerId)).invoices;
}

export type SaveBuyerReturnDraftInput = {
  invoiceId?: number;
  orderId?: number;
  supplierId?: string;
  returnId?: number;
  returnRef?: string;
  /** YYYY-MM-DD; the Date on Create Return. */
  returnDate?: string;
  reason: BuyerReturnReason;
  notes?: string | null;
  attachments?: string[];
  lines: Array<{ orderItemId: number; returnQty: number }>;
  buyerId: string;
  actorId: string;
};

function inputSource(input: {
  invoiceId?: number;
  orderId?: number;
  supplierId?: string;
}): ReturnSource {
  if (input.invoiceId) return { kind: "invoice", invoiceId: input.invoiceId };
  if (input.orderId) return { kind: "order", orderId: input.orderId };
  if (input.supplierId) return { kind: "none", supplierId: input.supplierId };
  throw new ORPCError("BAD_REQUEST", {
    message: "Choose an invoice, an order or a supplier",
  });
}

export async function saveBuyerReturnDraft(input: SaveBuyerReturnDraftInput) {
  if (!BUYER_RETURN_REASONS.includes(input.reason)) {
    throw new ORPCError("BAD_REQUEST", { message: "Choose a return reason" });
  }
  const source = inputSource(input);
  const catalog = await loadCatalog({
    buyerId: input.buyerId,
    source,
    skipReturnId: input.returnId,
  });
  const items = buildReturnItems(input.lines, catalog, input.reason);
  const total = subtotal(items).toFixed(2);
  const attachments =
    input.attachments && input.attachments.length > 0
      ? input.attachments
      : null;

  if (input.returnId) {
    const existing = await db.query.orderReturn.findFirst({
      where: eq(orderReturn.id, input.returnId),
      with: { order: { columns: { warehouseId: true } } },
    });
    if (
      !existing ||
      !existing.requestedByBuyer ||
      existing.userId !== input.buyerId ||
      existing.status !== "draft" ||
      !sameSource(rowSource(existing), source)
    ) {
      throw new ORPCError("NOT_FOUND", { message: "Draft return not found" });
    }
    const [updated] = await db
      .update(orderReturn)
      .set({
        orderId: catalog.anchorOrderId,
        reason: formatReturnReason(input.reason),
        returnType: "partial",
        items,
        totalAmount: total,
        notes: input.notes?.slice(0, 50) ?? null,
        attachments,
        returnDate: input.returnDate ?? existing.returnDate,
        returnRef:
          input.returnRef?.trim() ||
          existing.returnRef ||
          returnNumber(existing.id, existing.createdAt),
      })
      .where(eq(orderReturn.id, input.returnId))
      .returning();
    return { returnId: updated!.id, status: updated!.status };
  }

  const [created] = await db
    .insert(orderReturn)
    .values({
      orderId: catalog.anchorOrderId,
      invoiceId: catalog.invoiceId,
      referenceKind: catalog.kind,
      userId: input.buyerId,
      submittedBy: input.actorId,
      reason: formatReturnReason(input.reason),
      returnType: "partial",
      items,
      totalAmount: total,
      status: "draft",
      notes: input.notes?.slice(0, 50) ?? null,
      attachments,
      returnDate: input.returnDate ?? null,
      requestedByBuyer: true,
    })
    .returning();

  const ref =
    input.returnRef?.trim() || returnNumber(created!.id, created!.createdAt);
  await db
    .update(orderReturn)
    .set({ returnRef: ref })
    .where(eq(orderReturn.id, created!.id));

  return { returnId: created!.id, status: created!.status };
}

export async function submitBuyerReturn(input: SaveBuyerReturnDraftInput) {
  const saved = await saveBuyerReturnDraft(input);
  const [updated] = await db
    .update(orderReturn)
    .set({ status: "pending" })
    .where(
      and(
        eq(orderReturn.id, saved.returnId),
        eq(orderReturn.status, "draft"),
      ),
    )
    .returning();
  if (!updated) {
    throw new ORPCError("BAD_REQUEST", { message: "Return is no longer a draft" });
  }
  return { returnId: updated.id, status: updated.status };
}

export async function cancelBuyerReturnRequest(input: {
  buyerId: string;
  returnId: number;
}) {
  const row = await db.query.orderReturn.findFirst({
    where: eq(orderReturn.id, input.returnId),
  });
  if (
    !row ||
    !row.requestedByBuyer ||
    row.userId !== input.buyerId ||
    !["draft", "pending"].includes(row.status)
  ) {
    throw new ORPCError("NOT_FOUND", { message: "Return request not found" });
  }
  if (row.status === "draft") {
    await db.delete(orderReturn).where(eq(orderReturn.id, input.returnId));
    return { success: true, removed: true };
  }
  await db
    .update(orderReturn)
    .set({
      status: "rejected",
      adminNotes: BUYER_CANCELLED_NOTE,
      processedAt: new Date(),
    })
    .where(eq(orderReturn.id, input.returnId));
  return { success: true, removed: false };
}

export async function getBuyerReturnRequest(input: {
  buyerId: string;
  returnId: number;
}) {
  const row = await db.query.orderReturn.findFirst({
    where: and(
      eq(orderReturn.id, input.returnId),
      eq(orderReturn.userId, input.buyerId),
      eq(orderReturn.requestedByBuyer, true),
    ),
    with: { order: { columns: { warehouseId: true } } },
  });
  if (!row) {
    throw new ORPCError("NOT_FOUND", { message: "Return not found" });
  }
  const catalog = await loadCatalog({
    buyerId: input.buyerId,
    source: rowSource(row),
    skipReturnId: row.id,
  });
  const draft = row.status === "draft";
  return {
    returnId: row.id,
    returnNumber: returnNumber(row.id, row.createdAt),
    returnRef: row.returnRef ?? returnNumber(row.id, row.createdAt),
    returnDate: row.returnDate ?? dhakaDateString(row.createdAt),
    status: row.status,
    reason: row.reason,
    notes: row.notes,
    attachments: row.attachments ?? [],
    totalAmount: Number(row.totalAmount) || 0,
    reference: publicCatalog(catalog),
    lines: linesWithReturnQty(catalog, row.items ?? [], !draft),
    settlement: row.settlement,
    settlementAmount: row.settlementAmount
      ? Number(row.settlementAmount)
      : null,
    adminNotes: row.adminNotes,
    editable: draft,
    readOnly: !draft,
  };
}

async function loadSellerReturn(warehouseId: string, returnId: number) {
  const row = await db.query.orderReturn.findFirst({
    where: eq(orderReturn.id, returnId),
    with: { order: true },
  });
  if (
    !row?.order ||
    row.order.warehouseId !== warehouseId ||
    row.order.orderType !== "b2b" ||
    !row.requestedByBuyer
  ) {
    throw new ORPCError("NOT_FOUND", { message: "Return request not found" });
  }
  return row;
}

export async function acceptBuyerReturnRequest(input: {
  warehouseId: string;
  actorId: string;
  returnId: number;
  lines: Array<{ orderItemId: number; returnQty: number }>;
}) {
  const row = await loadSellerReturn(input.warehouseId, input.returnId);
  if (row.status !== "pending") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Only pending requests can be accepted",
    });
  }
  const catalog = await loadCatalog({
    buyerId: row.userId,
    source: rowSource(row),
    skipReturnId: row.id,
  });
  const requested = input.lines.length
    ? input.lines
    : (row.items ?? []).map((item) => ({
        orderItemId: item.orderItemId,
        returnQty: item.quantity,
      }));
  const reasonKey =
    BUYER_RETURN_REASONS.find((value) =>
      row.reason.toLowerCase().includes(value.replace("_", " ")),
    ) ?? "other";
  const items = buildReturnItems(requested, catalog, reasonKey);
  const [updated] = await db
    .update(orderReturn)
    .set({
      status: "approved",
      items,
      totalAmount: subtotal(items).toFixed(2),
      processedBy: input.actorId,
      processedAt: new Date(),
    })
    .where(
      and(eq(orderReturn.id, input.returnId), eq(orderReturn.status, "pending")),
    )
    .returning();
  if (!updated) {
    throw new ORPCError("BAD_REQUEST", { message: "Return was already updated" });
  }
  return { success: true, returnId: updated.id };
}

export async function rejectBuyerReturnRequest(input: {
  warehouseId: string;
  returnId: number;
  reason: string;
  actorId: string;
}) {
  const row = await loadSellerReturn(input.warehouseId, input.returnId);
  if (row.status !== "pending") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Only pending requests can be rejected",
    });
  }
  await db
    .update(orderReturn)
    .set({
      status: "rejected",
      adminNotes: input.reason.trim(),
      processedBy: input.actorId,
      processedAt: new Date(),
    })
    .where(eq(orderReturn.id, input.returnId));
  return { success: true };
}

export async function collectBuyerReturnRequest(input: {
  warehouseId: string;
  actorId: string;
  returnId: number;
}) {
  const row = await loadSellerReturn(input.warehouseId, input.returnId);
  if (row.status !== "approved") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Accept the return before collecting goods",
    });
  }
  if (!row.items?.length) {
    throw new ORPCError("BAD_REQUEST", { message: "Return has no items" });
  }
  const buyerId = row.userId;
  // Lines of an order or no-reference return can come from several orders.
  const orderLines = await db.query.orderItem.findMany({
    where: inArray(
      orderItem.id,
      row.items.map((item) => item.orderItemId),
    ),
    with: {
      order: { columns: { userId: true, warehouseId: true, orderType: true } },
    },
  });
  const linesById = new Map(orderLines.map((line) => [line.id, line]));

  await db.transaction(async (tx) => {
    let restocked = 0;
    for (const item of row.items ?? []) {
      const orderLine = linesById.get(item.orderItemId);
      if (
        !orderLine?.variantId ||
        orderLine.order?.userId !== buyerId ||
        orderLine.order?.warehouseId !== input.warehouseId
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message: `${item.productName} has no variant snapshot`,
        });
      }
      const qty = Number(item.quantity);
      const buyerVariantId = orderLine.targetVariantId ?? orderLine.variantId;
      const buyerInventory = await tx.query.inventory.findFirst({
        where: and(
          eq(inventory.ownerType, "shop"),
          eq(inventory.ownerId, buyerId),
          eq(inventory.variantId, buyerVariantId),
        ),
      });
      if (!buyerInventory || Number(buyerInventory.availableQty) < qty) {
        throw new ORPCError("BAD_REQUEST", {
          message: `${item.productName} does not have enough stock at the buyer's shop to return`,
        });
      }
      const quantityAfter = Number(buyerInventory.availableQty) - qty;
      await tx
        .update(inventory)
        .set({
          availableQty: quantityAfter.toFixed(4),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(inventory.id, buyerInventory.id),
            sql`${inventory.availableQty}::numeric >= ${qty}`,
          ),
        );
      await appendPurchaseInventoryMovement(tx, {
        createdById: input.actorId,
        idempotencyKey: `return:${input.returnId}:item:${item.orderItemId}:collect`,
        orderId: orderLine.orderId,
        orderItemId: item.orderItemId,
        ownerId: buyerId,
        ownerType: "shop",
        quantity: qty,
        quantityAfter,
        reason: "purchase_return",
        reference: row.returnRef ?? `RET-${input.returnId}`,
        totalCost: roundMoney(qty * Number(item.unitPrice)),
        unit: orderLine.inventoryUnit ?? orderLine.quantityUnit ?? "unit",
        unitCost: Number(item.unitPrice),
        variantId: buyerVariantId,
      });

      // Seller stock is kept in base units (e.g. pieces when sold in
      // cartons): convert with the line's inventory qty per sale unit.
      const saleQty = Number(orderLine.modifiedQty ?? orderLine.quantity) || 0;
      const baseQty = Number(orderLine.inventoryQty ?? 0);
      const sellerQty =
        saleQty > 0 && baseQty > 0
          ? Math.round(((baseQty * qty) / saleQty) * 100) / 100
          : qty;
      const [sellerStock] = await tx
        .insert(inventory)
        .values({
          ownerType: "warehouse",
          ownerId: input.warehouseId,
          variantId: orderLine.variantId,
          availableQty: String(sellerQty),
        })
        .onConflictDoUpdate({
          target: [inventory.ownerType, inventory.ownerId, inventory.variantId],
          set: {
            availableQty: sql`${inventory.availableQty}::numeric + ${sellerQty}`,
            updatedAt: new Date(),
          },
        })
        .returning({ availableQty: inventory.availableQty });
      // The seller's side of the same return, in its stock history.
      const lineValue = roundMoney(qty * Number(item.unitPrice));
      await appendPurchaseInventoryMovement(tx, {
        createdById: input.actorId,
        idempotencyKey: `return:${input.returnId}:item:${item.orderItemId}:seller-collect`,
        orderId: orderLine.orderId,
        orderItemId: item.orderItemId,
        ownerId: input.warehouseId,
        ownerType: "warehouse",
        quantity: sellerQty,
        quantityAfter: sellerStock ? Number(sellerStock.availableQty) : null,
        reason: "sale_return",
        reference: row.returnRef ?? `RET-${input.returnId}`,
        totalCost: lineValue,
        unit: orderLine.inventoryUnit ?? orderLine.quantityUnit ?? "unit",
        unitCost: sellerQty > 0 ? lineValue / sellerQty : 0,
        variantId: orderLine.variantId,
      });
      await returnExchangeEmpties(tx, {
        actorId: input.actorId,
        buyer: { ownerId: buyerId, ownerType: "shop" },
        line: orderLine,
        quantity: qty,
        returnId: input.returnId,
        seller: { ownerId: input.warehouseId, ownerType: "warehouse" },
      });
      restocked += 1;
      // order_item.returned_qty is left alone: it counts units cancelled
      // before delivery. The collected return row records what came back.
    }

    await tx
      .update(orderReturn)
      .set({
        status: "collected",
        collectedAt: new Date(),
        collectedBy: input.actorId,
        restocked,
      })
      .where(
        and(eq(orderReturn.id, input.returnId), eq(orderReturn.status, "approved")),
      );
  });

  return { success: true };
}

/** Invoices a return's amount comes off: oldest first. */
async function settlementInvoiceWhere(
  row: Awaited<ReturnType<typeof loadSellerReturn>>,
) {
  const source = rowSource(row);
  if (source.kind === "invoice") return eq(invoice.id, source.invoiceId);
  const orderIds =
    source.kind === "order"
      ? [source.orderId]
      : await buyerOrderIdsFrom(row.userId, source.supplierId);
  if (orderIds.length === 0) return undefined;
  return and(
    inArray(invoice.orderId, orderIds),
    eq(invoice.deliveryStatus, "delivered"),
  );
}

export async function settleBuyerReturnRequest(input: {
  warehouseId: string;
  actorId: string;
  returnId: number;
  settlement: "refund" | "adjust";
  amount: number;
}) {
  const row = await loadSellerReturn(input.warehouseId, input.returnId);
  if (row.status !== "collected") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Collect the goods before settling",
    });
  }
  if (row.settlement) {
    throw new ORPCError("BAD_REQUEST", {
      message: "This return is already settled",
    });
  }
  const amount = roundMoney(Math.max(0, input.amount));
  const returnValue = roundMoney(Number(row.totalAmount) || 0);
  if (amount > returnValue) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Settlement can't exceed the return subtotal",
    });
  }
  const kind = rowSource(row).kind;
  const where = await settlementInvoiceWhere(row);

  await db.transaction(async (tx) => {
    // Claim the return first so a double click can't settle it twice.
    const claimed = await tx
      .update(orderReturn)
      .set({ settlement: input.settlement })
      .where(
        and(eq(orderReturn.id, input.returnId), isNull(orderReturn.settlement)),
      )
      .returning({ id: orderReturn.id });
    if (claimed.length === 0) {
      throw new ORPCError("BAD_REQUEST", {
        message: "This return is already settled",
      });
    }

    const invoices = where
      ? await tx.query.invoice.findMany({
          where,
          orderBy: [asc(invoice.createdAt), asc(invoice.id)],
          columns: {
            id: true,
            orderId: true,
            invoiceNumber: true,
            dueAmount: true,
            paidAmount: true,
            returnAmount: true,
          },
        })
      : [];
    // Refund or Adjust, the return first comes off what is still due
    // (oldest invoice first): money never paid can't be refunded.
    const plan = allocateReturnSettlement({
      invoices: invoices.map((inv) => ({
        id: inv.id,
        due: Number(inv.dueAmount) || 0,
        paid: Number(inv.paidAmount) || 0,
      })),
      amount,
      capRefundAtPaid: kind !== "none",
    });
    const byId = new Map(invoices.map((inv) => [inv.id, inv]));
    const takenPerOrder = new Map<number, number>();
    for (const { id, take } of plan.takes) {
      const inv = byId.get(id)!;
      await tx
        .update(invoice)
        .set({
          dueAmount: Math.max(
            0,
            roundMoney(Number(inv.dueAmount) - take),
          ).toFixed(2),
          returnAmount: roundMoney(Number(inv.returnAmount) + take).toFixed(2),
        })
        .where(eq(invoice.id, id));
      takenPerOrder.set(
        inv.orderId,
        roundMoney((takenPerOrder.get(inv.orderId) ?? 0) + take),
      );
    }
    for (const [orderId, take] of takenPerOrder) {
      const parent = await tx.query.order.findFirst({
        where: eq(order.id, orderId),
        columns: { dueAmount: true, returnAmount: true },
      });
      if (!parent) continue;
      await tx
        .update(order)
        .set({
          dueAmount: Math.max(
            0,
            roundMoney(Number(parent.dueAmount) - take),
          ).toFixed(2),
          returnAmount: roundMoney(Number(parent.returnAmount) + take).toFixed(
            2,
          ),
        })
        .where(eq(order.id, orderId));
    }

    const taka = (value: number) => `৳${value.toLocaleString("en-IN")}`;
    const taken =
      plan.takes.length === 0
        ? null
        : kind === "invoice"
          ? `${taka(plan.reversal)} taken off the invoice due.`
          : `${taka(plan.reversal)} taken off the due of ${plan.takes
              .map(({ id, take }) => `${byId.get(id)!.invoiceNumber} (${taka(take)})`)
              .join(", ")}.`;
    const refundNote = [
      taken,
      plan.refund > 0
        ? `${taka(plan.refund)} to give back to the buyer; pay from Finance.`
        : null,
    ]
      .filter(Boolean)
      .join(" ");

    await tx
      .update(orderReturn)
      .set({
        settlement: input.settlement,
        settlementAmount: amount.toFixed(2),
        refundType: input.settlement === "adjust" ? "adjustment" : "cash",
        adminNotes: refundNote || null,
        processedBy: input.actorId,
      })
      .where(eq(orderReturn.id, input.returnId));
    await bookSaleReturn(tx, input.returnId);
    await bookPurchaseReturn(tx, input.returnId);
  });

  return { success: true };
}

export async function getSellerBuyerReturnRequest(input: {
  warehouseId: string;
  returnId: number;
}) {
  const row = await loadSellerReturn(input.warehouseId, input.returnId);
  const catalog = await loadCatalog({
    buyerId: row.userId,
    source: rowSource(row),
    skipReturnId: row.id,
  });
  const buyer = await db.query.user.findFirst({
    where: eq(user.id, row.userId),
    columns: {
      name: true,
      shopName: true,
      warehouseName: true,
      phoneNumber: true,
    },
  });
  return {
    returnId: row.id,
    returnNumber: returnNumber(row.id, row.createdAt),
    returnRef: row.returnRef ?? returnNumber(row.id, row.createdAt),
    returnDate: row.returnDate ?? dhakaDateString(row.createdAt),
    status: row.status,
    reason: row.reason,
    notes: row.notes,
    attachments: row.attachments ?? [],
    totalAmount: Number(row.totalAmount) || 0,
    settlement: row.settlement,
    settlementAmount: row.settlementAmount
      ? Number(row.settlementAmount)
      : null,
    adminNotes: row.adminNotes,
    buyer: {
      name:
        buyer?.warehouseName || buyer?.shopName || buyer?.name || "Customer",
      phone: buyer?.phoneNumber ?? null,
    },
    reference: publicCatalog(catalog),
    // The seller sees only what was asked for and may lower it.
    lines: linesWithReturnQty(catalog, row.items ?? [], true),
    canAccept: row.status === "pending",
    canReject: row.status === "pending",
    canCollect: row.status === "approved",
    canSettle: row.status === "collected" && !row.settlement,
  };
}

export async function listPendingBuyerReturnRequests(warehouseId: string) {
  const rows = await db
    .select({
      id: orderReturn.id,
      createdAt: orderReturn.createdAt,
      status: orderReturn.status,
      totalAmount: orderReturn.totalAmount,
      invoiceId: orderReturn.invoiceId,
      buyerId: order.userId,
    })
    .from(orderReturn)
    .innerJoin(order, eq(order.id, orderReturn.orderId))
    .where(
      and(
        eq(order.warehouseId, warehouseId),
        eq(order.orderType, "b2b"),
        eq(orderReturn.requestedByBuyer, true),
        inArray(orderReturn.status, ["pending", "approved"]),
      ),
    )
    .orderBy(desc(orderReturn.createdAt))
    .limit(100);

  const names = await db.query.user.findMany({
    where: (table, { inArray: within }) =>
      within(table.id, rows.map((row) => row.buyerId)),
    columns: { id: true, name: true, shopName: true, warehouseName: true },
  });
  const buyerNames = new Map(
    names.map((row) => [
      row.id,
      row.warehouseName || row.shopName || row.name,
    ]),
  );

  return rows.map((row) => ({
    returnId: row.id,
    returnNumber: returnNumber(row.id, row.createdAt),
    status: row.status,
    amount: Number(row.totalAmount) || 0,
    buyerName: buyerNames.get(row.buyerId) ?? "Customer",
    invoiceId: row.invoiceId,
  }));
}
