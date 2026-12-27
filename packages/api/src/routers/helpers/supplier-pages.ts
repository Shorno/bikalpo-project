import { db } from "@bikalpo-project/db";
import {
  category,
  financialLedger,
  inventory,
  invoice,
  order,
  orderItem,
  payment,
  paymentAllocation,
  product,
  productVariant,
  purchase,
  shopWarehouseConnection,
  supplier,
  user,
  warehouseApplication,
  warehouseWarehouseConnection,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import {
  type PaymentPiece,
  type SplitInvoice,
  splitPaymentsByInvoice,
} from "./payment-invoice-split";
import { deliveredDue } from "../../services/invoice-balance";
import { orderInvoiceDues } from "../../services/supplier-order-pay";
import {
  type PurchaseOrderStage,
  purchaseOrderStage,
} from "./purchase-order-stage";

/**
 * Supplier pages (client review 2026-12-12). The retailer and the wholesaler
 * both have manual Suppliers and platform Connected Suppliers (other
 * wholesalers they are connected to; a wholesaler's come from
 * `warehouse_warehouse_connection`, a retailer's from
 * `shop_warehouse_connection`). All
 * share one list and one detail layout. List: the purchase filter (Date range,
 * Status, Name), columns ID, Supplier Name, Location, Purchase; Purchase is
 * the last 12 months unless a date range is picked. Detail: basic and business
 * information, purchase history, payment history, location and actions.
 */

/** Whose suppliers: a retailer's shop or a wholesaler's warehouse. */
export type SupplierPortal = "shop" | "warehouse";

/** Manual purchase detail pages, per portal. */
const MANUAL_PURCHASE_BASE: Record<SupplierPortal, string> = {
  shop: "/dashboard/purchases/manual",
  warehouse: "/warehouse/dashboard/purchases/manual",
};

export const supplierKindSchema = z.enum(["manual", "connected"]);
export type SupplierKind = z.infer<typeof supplierKindSchema>;

export const supplierPageListInput = z.object({
  /**
   * "all" is the one Suppliers list (client 2026-12-14): manual suppliers and
   * the platform wholesalers bought from, side by side.
   */
  kind: z.enum(["manual", "connected", "all"]),
  search: z.string().optional(),
  status: z.enum(["active", "inactive"]).optional(),
  /** A supplier key from `names` (manual id or warehouse user id). */
  name: z.string().optional(),
  /** Start of the picked date range; without it Purchase covers 12 months. */
  dateFrom: z.string().datetime().optional(),
});

export const supplierPageDetailInput = z.object({
  kind: supplierKindSchema,
  /** Manual supplier id, or the connected warehouse's user id. */
  id: z.string().min(1),
});

const ACTIVE_WINDOW_DAYS = 45;
const PURCHASE_STATUS_LABELS: Record<PurchaseOrderStage, string> = {
  submitted: "Submitted",
  accepted: "Accepted",
  invoiced: "Invoiced",
  delivering: "Delivering",
  delivered: "Delivered",
};

const toNumber = (value: string | number | null | undefined) =>
  Number(value || 0);

function twelveMonthsAgo(now = new Date()) {
  return new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
}

/** Manual suppliers have no code of their own yet: SUP-0007 from the id. */
export function manualSupplierCode(id: number) {
  return `SUP-${String(id).padStart(4, "0")}`;
}

function paymentMethodLabel(method: string | null | undefined) {
  const value = (method || "").toLowerCase();
  if (!value) return "Cash";
  if (value.includes("bank")) return "Bank";
  if (["bkash", "nagad", "rocket", "mobile"].some((m) => value.includes(m)))
    return "Mobile banking";
  if (value.includes("card")) return "Card";
  if (value.includes("cash")) return "Cash";
  return method as string;
}

type ListRow = {
  kind: SupplierKind;
  key: string;
  code: string | null;
  name: string;
  company: string | null;
  category: string | null;
  location: string | null;
  phone: string | null;
  purchase: number;
  status: "active" | "inactive";
};

/** A wholesaler's ID (WAREHOUSE-2026-000001), from its application. */
export async function applicationNumbers(warehouseIds: string[]) {
  if (warehouseIds.length === 0) return new Map<string, string>();
  const rows = await db
    .select({
      userId: warehouseApplication.userId,
      applicationNumber: warehouseApplication.applicationNumber,
    })
    .from(warehouseApplication)
    .where(inArray(warehouseApplication.userId, warehouseIds))
    .orderBy(desc(warehouseApplication.createdAt));
  const map = new Map<string, string>();
  for (const row of rows) {
    if (row.applicationNumber && !map.has(row.userId)) {
      map.set(row.userId, row.applicationNumber);
    }
  }
  return map;
}

/** Each connected warehouse's main category: most stocked, else most ordered. */
async function warehouseCategories(shopId: string, warehouseIds: string[]) {
  const map = new Map<string, string>();
  if (warehouseIds.length === 0) return map;

  const pickTop = (
    rows: { warehouseId: string | null; name: string; n: number }[],
  ) => {
    const best = new Map<string, { name: string; n: number }>();
    for (const row of rows) {
      if (!row.warehouseId) continue;
      const current = best.get(row.warehouseId);
      if (!current || row.n > current.n) {
        best.set(row.warehouseId, { name: row.name, n: row.n });
      }
    }
    return best;
  };

  const stocked = await db
    .select({
      warehouseId: inventory.ownerId,
      name: category.name,
      n: count(),
    })
    .from(inventory)
    .innerJoin(productVariant, eq(inventory.variantId, productVariant.id))
    .innerJoin(product, eq(productVariant.productId, product.id))
    .innerJoin(category, eq(product.categoryId, category.id))
    .where(
      and(
        eq(inventory.ownerType, "warehouse"),
        inArray(inventory.ownerId, warehouseIds),
        sql`CAST(${inventory.availableQty} AS NUMERIC) > 0`,
      ),
    )
    .groupBy(inventory.ownerId, category.name);

  const ordered = await db
    .select({
      warehouseId: order.warehouseId,
      name: category.name,
      n: count(),
    })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .innerJoin(product, eq(orderItem.productId, product.id))
    .innerJoin(category, eq(product.categoryId, category.id))
    .where(
      and(eq(order.userId, shopId), inArray(order.warehouseId, warehouseIds)),
    )
    .groupBy(order.warehouseId, category.name);

  const topOrdered = pickTop(
    ordered.map((row) => ({ ...row, n: Number(row.n) })),
  );
  const topStocked = pickTop(
    stocked.map((row) => ({ ...row, n: Number(row.n) })),
  );
  for (const id of warehouseIds) {
    const name = topStocked.get(id)?.name ?? topOrdered.get(id)?.name;
    if (name) map.set(id, name);
  }
  return map;
}

async function manualRows(shopId: string, from: Date): Promise<ListRow[]> {
  const suppliers = await db.query.supplier.findMany({
    where: eq(supplier.addedBy, shopId),
    with: { category: { columns: { name: true } } },
    orderBy: [desc(supplier.createdAt)],
  });
  if (suppliers.length === 0) return [];

  const totals = await db
    .select({
      supplierId: purchase.supplierId,
      total: sql<string>`COALESCE(SUM(${purchase.total}::numeric), 0)`,
    })
    .from(purchase)
    .where(
      and(
        eq(purchase.warehouseId, shopId),
        inArray(
          purchase.supplierId,
          suppliers.map((item) => item.id),
        ),
        ne(purchase.status, "cancelled"),
        sql`COALESCE(${purchase.purchaseDate}::timestamp, ${purchase.createdAt}) >= ${from.toISOString()}`,
      ),
    )
    .groupBy(purchase.supplierId);
  const totalBySupplier = new Map(
    totals.map((row) => [row.supplierId, toNumber(row.total)]),
  );

  return suppliers.map((item) => ({
    kind: "manual" as const,
    key: String(item.id),
    code: manualSupplierCode(item.id),
    name: item.name,
    company: item.company,
    category: item.category?.name ?? null,
    location: item.address,
    phone: item.phone,
    purchase: totalBySupplier.get(item.id) ?? 0,
    status: item.status === "active" ? "active" : "inactive",
  }));
}

/**
 * The buyer's connections to supplier wholesalers: a retailer's from
 * `shop_warehouse_connection`, a wholesaler's from
 * `warehouse_warehouse_connection`. Same shape either way.
 */
async function supplierConnections(
  buyerId: string,
  portal: SupplierPortal,
  options: { activeOnly?: boolean; warehouseId?: string } = {},
): Promise<{ warehouseId: string; connectedAt: Date | null }[]> {
  if (portal === "warehouse") {
    const table = warehouseWarehouseConnection;
    return db
      .select({
        warehouseId: table.supplierWarehouseId,
        connectedAt: table.connectedAt,
      })
      .from(table)
      .where(
        and(
          eq(table.buyerWarehouseId, buyerId),
          options.activeOnly ? eq(table.status, "active") : undefined,
          options.warehouseId
            ? eq(table.supplierWarehouseId, options.warehouseId)
            : undefined,
        ),
      );
  }
  const table = shopWarehouseConnection;
  return db
    .select({ warehouseId: table.warehouseId, connectedAt: table.connectedAt })
    .from(table)
    .where(
      and(
        eq(table.shopId, buyerId),
        options.activeOnly ? eq(table.status, "active") : undefined,
        options.warehouseId
          ? eq(table.warehouseId, options.warehouseId)
          : undefined,
      ),
    );
}

/**
 * The wholesalers this buyer bought from on the platform (client 2026-12-14:
 * ordering from a wholesaler's store makes it a supplier, no connect request
 * needed), keyed to when it became one: the first order that wasn't
 * cancelled. Optionally just one wholesaler.
 */
async function orderedFrom(buyerId: string, warehouseId?: string) {
  const supplierUser = alias(user, "supplier_user");
  const rows = await db
    .select({
      warehouseId: order.warehouseId,
      firstOrderAt: sql<Date>`MIN(${order.createdAt})`.mapWith(
        (value) => new Date(value),
      ),
    })
    .from(order)
    .innerJoin(supplierUser, eq(order.warehouseId, supplierUser.id))
    .where(
      and(
        eq(order.userId, buyerId),
        eq(supplierUser.role, "warehouse"),
        ne(order.status, "cancelled"),
        warehouseId ? eq(order.warehouseId, warehouseId) : undefined,
      ),
    )
    .groupBy(order.warehouseId);
  return rows.filter(
    (row): row is { warehouseId: string; firstOrderAt: Date } =>
      Boolean(row.warehouseId) && row.warehouseId !== buyerId,
  );
}

/**
 * Platform suppliers: wholesalers bought from, plus any still linked by an
 * active connection from the old connect flow. Joined = the connection date,
 * else the first order.
 */
async function platformSuppliers(
  buyerId: string,
  portal: SupplierPortal,
  warehouseId?: string,
) {
  const [links, ordered] = await Promise.all([
    supplierConnections(buyerId, portal, { activeOnly: true, warehouseId }),
    orderedFrom(buyerId, warehouseId),
  ]);
  const joinedAt = new Map<string, Date | null>();
  for (const row of ordered) joinedAt.set(row.warehouseId, row.firstOrderAt);
  for (const link of links) {
    joinedAt.set(link.warehouseId, link.connectedAt ?? joinedAt.get(link.warehouseId) ?? null);
  }
  return joinedAt;
}

async function connectedRows(
  shopId: string,
  from: Date,
  portal: SupplierPortal,
): Promise<ListRow[]> {
  const connectedAtById = await platformSuppliers(shopId, portal);
  if (connectedAtById.size === 0) return [];
  const connections = (
    await db
      .select({
        warehouseId: user.id,
        warehouseName: user.warehouseName,
        name: user.name,
        address: user.warehouseAddress,
        phone: user.phoneNumber,
      })
      .from(user)
      .where(inArray(user.id, [...connectedAtById.keys()]))
  ).map((row) => ({
    ...row,
    connectedAt: connectedAtById.get(row.warehouseId) ?? null,
  }));
  if (connections.length === 0) return [];

  const ids = connections.map((row) => row.warehouseId);
  const orders = await db
    .select({
      warehouseId: order.warehouseId,
      status: order.status,
      total: order.total,
      createdAt: order.createdAt,
    })
    .from(order)
    .where(and(eq(order.userId, shopId), inArray(order.warehouseId, ids)));

  const purchaseBy = new Map<string, number>();
  const lastOrderBy = new Map<string, Date>();
  const openBy = new Set<string>();
  for (const row of orders) {
    if (!row.warehouseId) continue;
    if (["cancelled", "returned"].includes(row.status)) continue;
    if (row.createdAt >= from) {
      purchaseBy.set(
        row.warehouseId,
        (purchaseBy.get(row.warehouseId) ?? 0) + toNumber(row.total),
      );
    }
    const last = lastOrderBy.get(row.warehouseId);
    if (!last || row.createdAt > last) {
      lastOrderBy.set(row.warehouseId, row.createdAt);
    }
    if (["pending", "confirmed", "processing"].includes(row.status)) {
      openBy.add(row.warehouseId);
    }
  }

  const [codes, categories] = await Promise.all([
    applicationNumbers(ids),
    warehouseCategories(shopId, ids),
  ]);
  const windowMs = ACTIVE_WINDOW_DAYS * 24 * 60 * 60 * 1000;

  return connections.map((row) => {
    const reference = lastOrderBy.get(row.warehouseId) ?? row.connectedAt;
    const active =
      openBy.has(row.warehouseId) ||
      (reference ? Date.now() - reference.getTime() <= windowMs : false);
    return {
      kind: "connected" as const,
      key: row.warehouseId,
      code: codes.get(row.warehouseId) ?? null,
      name: row.warehouseName || row.name || "Connected supplier",
      company: null,
      category: categories.get(row.warehouseId) ?? null,
      location: row.address,
      phone: row.phone,
      purchase: purchaseBy.get(row.warehouseId) ?? 0,
      status: active ? "active" : "inactive",
    };
  });
}

export async function listSupplierPage(
  ownerId: string,
  input: z.infer<typeof supplierPageListInput>,
  portal: SupplierPortal = "shop",
) {
  const from = input.dateFrom ? new Date(input.dateFrom) : twelveMonthsAgo();
  const [manual, connected] = await Promise.all([
    input.kind === "connected" ? [] : manualRows(ownerId, from),
    input.kind === "manual" ? [] : connectedRows(ownerId, from, portal),
  ]);
  const all = [...manual, ...connected];

  // The Name filter lists every supplier, whatever the other filters say.
  const names = all
    .map((row) => ({ value: row.key, label: row.name }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const search = input.search?.trim().toLowerCase();
  const suppliers = all
    .filter((row) => !input.name || row.key === input.name)
    .filter((row) => !input.status || row.status === input.status)
    // A picked date range shows the suppliers bought from in that range.
    .filter((row) => !input.dateFrom || row.purchase > 0)
    .filter(
      (row) =>
        !search ||
        [row.name, row.code, row.company, row.phone, row.location, row.category]
          .filter(Boolean)
          .some((value) => (value as string).toLowerCase().includes(search)),
    )
    .sort((a, b) => b.purchase - a.purchase || a.name.localeCompare(b.name));

  return {
    suppliers,
    names,
    purchaseFrom: from.toISOString(),
    lastTwelveMonths: !input.dateFrom,
  };
}

type PurchaseRow = {
  id: number;
  number: string;
  date: Date | string | null;
  items: number;
  amount: number;
  due: number;
  status: string;
  href: string;
};

type PaymentRow = {
  id: string;
  /** Rows of one payment (one per invoice) share this; the header counts it. */
  paymentId: string;
  date: Date | string | null;
  invoiceNumber: string | null;
  orderNumber: string | null;
  method: string;
  amount: number;
  /** Bank/mobile transaction or receipt reference, when one was recorded. */
  reference: string | null;
  /**
   * What each invoice number opens in the invoice viewer (client
   * 2026-12-14): a wholesaler's invoice, or a manual purchase's bill.
   */
  documents: Array<
    | { number: string; kind: "invoice"; invoiceId: number }
    | { number: string; kind: "purchase"; purchaseId: number }
  >;
};

async function manualDetail(
  shopId: string,
  id: number,
  portal: SupplierPortal,
) {
  const sup = await db.query.supplier.findFirst({
    where: and(eq(supplier.id, id), eq(supplier.addedBy, shopId)),
    with: { category: { columns: { id: true, name: true } } },
  });
  if (!sup) throw new ORPCError("NOT_FOUND", { message: "Supplier not found" });

  const purchases = await db.query.purchase.findMany({
    where: and(eq(purchase.warehouseId, shopId), eq(purchase.supplierId, id)),
    with: { items: { columns: { id: true } } },
    orderBy: [desc(purchase.createdAt)],
  });

  const purchaseRows: PurchaseRow[] = purchases.map((row) => ({
    id: row.id,
    number: row.purchaseNumber,
    date: row.purchaseDate ?? row.createdAt,
    items: row.items.length,
    amount: toNumber(row.total),
    due: toNumber(row.dueAmount),
    status:
      row.status === "cancelled"
        ? "Cancelled"
        : toNumber(row.dueAmount) <= 0
          ? "Paid"
          : toNumber(row.paidAmount) > 0
            ? "Partial"
            : "Due",
    href: `${MANUAL_PURCHASE_BASE[portal]}/${row.id}`,
  }));

  const numberByPurchase = new Map(
    purchases.map((row) => [row.id, row.purchaseNumber]),
  );
  const invoiceByPurchase = new Map(
    purchases.map((row) => [row.id, row.supplierInvoiceNo ?? null]),
  );
  const purchasePayments =
    purchases.length === 0
      ? []
      : await db
          .select({
            id: payment.id,
            purchaseId: payment.purchaseId,
            method: payment.paymentMethod,
            amount: payment.amount,
            date: payment.createdAt,
            completedAt: payment.completedAt,
            referenceNo: payment.referenceNo,
            transactionId: payment.transactionId,
          })
          .from(payment)
          .where(
            and(
              inArray(
                payment.purchaseId,
                purchases.map((row) => row.id),
              ),
              eq(payment.status, "completed"),
              eq(payment.entryType, "payment"),
            ),
          );

  // Payments made with the supplier Pay action (Finance → Payable).
  const ledgerPayments = await db
    .select({
      id: financialLedger.id,
      amount: financialLedger.amount,
      description: financialLedger.description,
      date: financialLedger.createdAt,
    })
    .from(financialLedger)
    .where(
      and(
        eq(financialLedger.ownerId, shopId),
        eq(financialLedger.ownerType, portal),
        eq(financialLedger.referenceType, "supplier_payment"),
        eq(financialLedger.referenceId, id),
      ),
    );

  const payments: PaymentRow[] = [
    ...purchasePayments.map((row) => ({
      id: `p${row.id}`,
      paymentId: `p${row.id}`,
      date: row.completedAt ?? row.date,
      invoiceNumber: row.purchaseId
        ? (invoiceByPurchase.get(row.purchaseId) ?? null)
        : null,
      orderNumber: row.purchaseId
        ? (numberByPurchase.get(row.purchaseId) ?? null)
        : null,
      method: paymentMethodLabel(row.method),
      amount: toNumber(row.amount),
      reference: row.referenceNo || row.transactionId || null,
      documents: row.purchaseId
        ? [
            {
              number:
                invoiceByPurchase.get(row.purchaseId) ||
                numberByPurchase.get(row.purchaseId) ||
                "Bill",
              kind: "purchase" as const,
              purchaseId: row.purchaseId,
            },
          ]
        : [],
    })),
    ...ledgerPayments.map((row) => ({
      id: `l${row.id}`,
      paymentId: `l${row.id}`,
      date: row.date,
      invoiceNumber: null,
      orderNumber: null,
      method: paymentMethodLabel(row.description),
      amount: toNumber(row.amount),
      reference: null,
      documents: [],
    })),
  ].sort(
    (a, b) => new Date(b.date ?? 0).getTime() - new Date(a.date ?? 0).getTime(),
  );

  return {
    supplier: {
      kind: "manual" as const,
      key: String(sup.id),
      code: manualSupplierCode(sup.id),
      name: sup.name,
      status: sup.status === "active" ? "active" : "inactive",
      phone: sup.phone,
      email: sup.email,
      location: sup.address,
      category: sup.category?.name ?? null,
      company: sup.company,
      contactPerson: sup.contactPerson,
      joinedAt: sup.createdAt,
      creditLimit: toNumber(sup.creditLimit),
      payable: toNumber(sup.currentPayable),
      tradeLicenseNumber: null as string | null,
      yearsInBusiness: null as string | null,
      storeSlug: null as string | null,
      coordinates: null as { lat: number; lng: number } | null,
      // The edit form needs the raw fields.
      form: {
        name: sup.name,
        company: sup.company ?? "",
        contactPerson: sup.contactPerson ?? "",
        phone: sup.phone ?? "",
        email: sup.email ?? "",
        address: sup.address ?? "",
        notes: sup.notes ?? "",
        creditLimit: sup.creditLimit ?? "0",
        returnPackAgreement: sup.returnPackAgreement,
        categoryId: sup.categoryId,
      },
    },
    purchases: purchaseRows,
    payments,
  };
}

async function connectedDetail(
  shopId: string,
  warehouseId: string,
  portal: SupplierPortal,
) {
  const joinedAt = await platformSuppliers(shopId, portal, warehouseId);
  const link = joinedAt.has(warehouseId)
    ? { connectedAt: joinedAt.get(warehouseId) ?? null }
    : null;
  const [found] = link
    ? await db
        .select({
          warehouseId: user.id,
          warehouseName: user.warehouseName,
          warehouseSlug: user.warehouseSlug,
          name: user.name,
          phone: user.phoneNumber,
          email: user.email,
          address: user.warehouseAddress,
          lat: user.warehouseLat,
          lng: user.warehouseLng,
        })
        .from(user)
        .where(eq(user.id, warehouseId))
        .limit(1)
    : [];
  if (!link || !found) {
    throw new ORPCError("NOT_FOUND", { message: "Supplier not found" });
  }
  const row = { ...found, connectedAt: link.connectedAt };

  const [application] = await db
    .select({
      applicationNumber: warehouseApplication.applicationNumber,
      tradeLicenseNumber: warehouseApplication.tradeLicenseNumber,
      yearsInBusiness: warehouseApplication.yearsInBusiness,
    })
    .from(warehouseApplication)
    .where(eq(warehouseApplication.userId, warehouseId))
    .orderBy(desc(warehouseApplication.createdAt))
    .limit(1);

  const orders = await db
    .select({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      total: order.total,
      createdAt: order.createdAt,
    })
    .from(order)
    .where(and(eq(order.userId, shopId), eq(order.warehouseId, warehouseId)))
    .orderBy(desc(order.createdAt));
  const orderIds = orders.map((item) => item.id);

  const [invoices, itemCounts] =
    orderIds.length === 0
      ? [[], []]
      : await Promise.all([
          db
            .select({
              id: invoice.id,
              orderId: invoice.orderId,
              invoiceNumber: invoice.invoiceNumber,
              deliveryStatus: invoice.deliveryStatus,
              dueAmount: invoice.dueAmount,
              total: invoice.grandTotal,
            })
            .from(invoice)
            .where(inArray(invoice.orderId, orderIds))
            .orderBy(invoice.createdAt, invoice.id),
          db
            .select({ orderId: orderItem.orderId, n: count() })
            .from(orderItem)
            .where(inArray(orderItem.orderId, orderIds))
            .groupBy(orderItem.orderId),
        ]);

  const invoicesByOrder = new Map<number, typeof invoices>();
  for (const item of invoices) {
    if (item.orderId == null) continue;
    const list = invoicesByOrder.get(item.orderId) ?? [];
    list.push(item);
    invoicesByOrder.set(item.orderId, list);
  }
  const itemsByOrder = new Map(
    itemCounts.map((item) => [item.orderId, Number(item.n)]),
  );

  // Due per order from each invoice's open balance, the same figure the
  // Pay form offers (client 2026-12-17).
  const duesByOrder = await orderInvoiceDues(db, orderIds);

  const purchaseRows: PurchaseRow[] = [];
  for (const item of orders) {
    const orderInvoices = invoicesByOrder.get(item.id) ?? [];
    const stage = purchaseOrderStage(item.status, orderInvoices);
    // Cancelled and returned orders stay out, as on Purchase Orders.
    if (!stage) continue;
    purchaseRows.push({
      id: item.id,
      number: item.orderNumber,
      date: item.createdAt,
      items: itemsByOrder.get(item.id) ?? 0,
      amount: toNumber(item.total),
      due:
        Math.round(
          (duesByOrder.get(item.id) ?? []).reduce(
            (sum, inv) => sum + inv.due,
            0,
          ) * 100,
        ) / 100,
      status:
        stage === "invoiced" && item.status === "partially_invoiced"
          ? "Invoiced (Partial)"
          : PURCHASE_STATUS_LABELS[stage],
      // Each portal's purchase order detail.
      href:
        portal === "warehouse"
          ? `/warehouse/dashboard/purchases/${item.id}`
          : `/dashboard/orders/${item.id}`,
    });
  }

  const orderNumberById = new Map(
    orders.map((item) => [item.id, item.orderNumber]),
  );
  const invoiceNumberById = new Map(
    invoices.map((item) => [item.id, item.invoiceNumber]),
  );
  const paymentRows =
    orderIds.length === 0
      ? []
      : await db
          .select({
            id: payment.id,
            orderId: payment.orderId,
            method: payment.paymentMethod,
            amount: payment.amount,
            date: payment.createdAt,
            completedAt: payment.completedAt,
            referenceNo: payment.referenceNo,
            transactionId: payment.transactionId,
          })
          .from(payment)
          .where(
            and(
              inArray(payment.orderId, orderIds),
              eq(payment.status, "completed"),
              eq(payment.entryType, "payment"),
            ),
          );
  const allocations =
    paymentRows.length === 0
      ? []
      : await db
          .select({
            paymentId: paymentAllocation.paymentId,
            invoiceId: paymentAllocation.invoiceId,
            amount: paymentAllocation.amount,
          })
          .from(paymentAllocation)
          .where(
            inArray(
              paymentAllocation.paymentId,
              paymentRows.map((item) => item.id),
            ),
          );
  // One row per invoice a payment covered (client 2026-12-15).
  const allocationsByPayment = new Map<number, PaymentPiece[]>();
  for (const item of allocations) {
    if (!invoiceNumberById.has(item.invoiceId)) continue;
    const list = allocationsByPayment.get(item.paymentId) ?? [];
    list.push({ invoiceId: item.invoiceId, amount: toNumber(item.amount) });
    allocationsByPayment.set(item.paymentId, list);
  }
  const splitInvoicesByOrder = new Map<number, SplitInvoice[]>();
  for (const [orderId, list] of invoicesByOrder) {
    splitInvoicesByOrder.set(
      orderId,
      list.map((item) => ({ id: item.id, total: toNumber(item.total) })),
    );
  }
  const pieces = splitPaymentsByInvoice(
    paymentRows.map((item) => ({
      id: item.id,
      orderId: item.orderId,
      amount: toNumber(item.amount),
      date: item.completedAt ?? item.date,
    })),
    splitInvoicesByOrder,
    allocationsByPayment,
  );

  const payments: PaymentRow[] = paymentRows
    .flatMap((item) =>
      (pieces.get(item.id) ?? []).map((piece) => {
        const number =
          piece.invoiceId == null
            ? null
            : (invoiceNumberById.get(piece.invoiceId) ?? null);
        return {
          id: `p${item.id}-${piece.invoiceId ?? "none"}`,
          paymentId: `o${item.id}`,
          date: item.completedAt ?? item.date,
          invoiceNumber: number,
          orderNumber: item.orderId
            ? (orderNumberById.get(item.orderId) ?? null)
            : null,
          method: paymentMethodLabel(item.method),
          amount: piece.amount,
          reference: item.referenceNo || item.transactionId || null,
          documents:
            number && piece.invoiceId != null
              ? [
                  {
                    number,
                    kind: "invoice" as const,
                    invoiceId: piece.invoiceId,
                  },
                ]
              : [],
        };
      }),
    )
    .sort(
      (a, b) =>
        new Date(b.date ?? 0).getTime() - new Date(a.date ?? 0).getTime(),
    );

  const categories = await warehouseCategories(shopId, [warehouseId]);
  const lastOrder = orders.find(
    (item) => !["cancelled", "returned"].includes(item.status),
  );
  const reference = lastOrder?.createdAt ?? row.connectedAt;
  const active =
    orders.some((item) =>
      ["pending", "confirmed", "processing"].includes(item.status),
    ) ||
    (reference
      ? Date.now() - reference.getTime() <=
        ACTIVE_WINDOW_DAYS * 24 * 60 * 60 * 1000
      : false);

  return {
    supplier: {
      kind: "connected" as const,
      key: row.warehouseId,
      code: application?.applicationNumber ?? null,
      name: row.warehouseName || row.name || "Connected supplier",
      status: active ? "active" : "inactive",
      phone: row.phone,
      email: row.email,
      location: row.address,
      category: categories.get(warehouseId) ?? null,
      company: null as string | null,
      contactPerson: row.name,
      joinedAt: row.connectedAt,
      creditLimit: null as number | null,
      // What is owed now, as on Payable; the rows also count goods on their way.
      payable: await deliveredDue(orderIds),
      tradeLicenseNumber: application?.tradeLicenseNumber ?? null,
      yearsInBusiness: application?.yearsInBusiness ?? null,
      storeSlug: row.warehouseSlug,
      coordinates: coordinates(row.lat, row.lng),
      form: null,
    },
    purchases: purchaseRows,
    payments,
  };
}

function coordinates(lat: string | null, lng: string | null) {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!lat || !lng || !Number.isFinite(latitude) || !Number.isFinite(longitude))
    return null;
  return { lat: latitude, lng: longitude };
}

export async function supplierPageDetail(
  shopId: string,
  input: z.infer<typeof supplierPageDetailInput>,
  portal: SupplierPortal = "shop",
) {
  if (input.kind === "manual") {
    const id = Number(input.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new ORPCError("NOT_FOUND", { message: "Supplier not found" });
    }
    return manualDetail(shopId, id, portal);
  }
  return connectedDetail(shopId, input.id, portal);
}
