import { db } from "@bikalpo-project/db";
import {
  invoice,
  journalEntry,
  journalLine,
  order,
  orderItem,
  orderReturn,
  payment,
  paymentAllocation,
  sellerApplication,
  user,
  warehouseApplication,
  warehousePosCustomer,
  warehousePosPayment,
  warehousePosSale,
  warehousePosSaleItem,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  notLike,
  type SQL,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import { shopOrWarehousePermissionProcedure } from "../index";
import {
  type PaymentPiece,
  type SplitInvoice,
  splitPaymentsByInvoice,
} from "./helpers/payment-invoice-split";
import {
  customerOrderPayOptions,
  payCustomerOrder,
  payCustomerSale,
} from "../services/customer-pay";
import { deliveredDue, invoiceBalances } from "../services/invoice-balance";
import { normalizePosPhone } from "../services/owner-pos";
import { orderInvoiceDues } from "../services/supplier-order-pay";
import { shopOrWarehouseOwnerScope } from "../shop-portal-scope";

/**
 * Customer pages (client review 2026-12-12), shared by the retailer
 * (customers = consumers) and the wholesaler (customers = retailers and other
 * wholesalers). Someone is a customer once the seller adds them by hand (name
 * + phone) or once one of their online orders is completed (delivered). POS
 * walk-ins never count. A hand-added customer whose phone or account matches
 * an online buyer is one customer, with both histories.
 */

type Owner = { ownerType: "shop" | "warehouse"; ownerId: string };

const toNumber = (value: string | number | null | undefined) =>
  Number(value ?? 0) || 0;

// An order is owed only once it is invoiced or delivered; before that its
// due is just the order total waiting to be billed.
const BILLED_STATUSES = new Set([
  "partially_invoiced",
  "invoiced",
  "delivered",
]);

/**
 * An invoice the customer detail can open in the shared invoice viewer: an
 * online order's invoice, or a POS sale's receipt (client 2026-12-12).
 */
type InvoiceLink = { kind: "invoice" | "pos"; id: number; number: string };

/** An unpaid bill on Receivable: total less returned less paid is the due. */
type UnpaidBill = InvoiceLink & {
  date: Date;
  orderNumber: string | null;
  total: number;
  returned: number;
  paid: number;
  due: number;
};

const OPEN_STATUSES = new Set([
  "pending",
  "approved",
  "ready_for_dispatch",
  "partially_invoiced",
  "invoiced",
  "matching_shop",
  "negotiating",
  "confirmed",
  "processing",
]);

function ownerScope(sessionUser: { id: string; role?: string | null }) {
  return shopOrWarehouseOwnerScope(sessionUser, "contacts") as Owner;
}

function payScope(sessionUser: { id: string; role?: string | null }) {
  return { ...ownerScope(sessionUser), actorId: sessionUser.id };
}

function posOwnerCondition(owner: Owner) {
  return owner.ownerType === "shop"
    ? eq(warehousePosCustomer.shopId, owner.ownerId)
    : eq(warehousePosCustomer.warehouseId, owner.ownerId);
}

function orderOwnerCondition(owner: Owner): SQL {
  return owner.ownerType === "shop"
    ? (and(eq(order.shopId, owner.ownerId), eq(order.orderType, "b2c")) as SQL)
    : eq(order.warehouseId, owner.ownerId);
}

function posSaleOwnerCondition(owner: Owner) {
  return owner.ownerType === "shop"
    ? eq(warehousePosSale.shopId, owner.ownerId)
    : eq(warehousePosSale.warehouseId, owner.ownerId);
}

export function manualCustomerCode(id: number) {
  return `CUS-${String(id).padStart(4, "0")}`;
}

function joinParts(parts: Array<string | null | undefined>) {
  const seen = new Set<string>();
  return (
    parts
      .map((part) => part?.trim())
      .filter((part): part is string => {
        if (!part) return false;
        const key = part.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .join(", ") || null
  );
}

type OrderRow = {
  id: number;
  orderNumber: string;
  userId: string;
  status: string;
  total: string;
  dueAmount: string | null;
  createdAt: Date;
  deliveredAt: Date | null;
  updatedAt: Date;
  shippingName: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingArea: string | null;
  shippingCity: string;
};

type BuyerInfo = {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  shopName: string | null;
  warehouseName: string | null;
  warehouseSlug: string | null;
};

type Customer = {
  key: string;
  posId: number | null;
  userId: string | null;
  code: string | null;
  name: string;
  owner: string | null;
  phone: string | null;
  area: string | null;
  address: string | null;
  joinedAt: Date | null;
  storeSlug: string | null;
  orders: OrderRow[];
};

/** User ID per customer: their wholesaler or retailer application number. */
export async function sellerCodes(userIds: string[]) {
  const codes = new Map<string, string>();
  if (userIds.length === 0) return codes;
  const [warehouses, shops] = await Promise.all([
    db
      .select({
        userId: warehouseApplication.userId,
        code: warehouseApplication.applicationNumber,
      })
      .from(warehouseApplication)
      .where(inArray(warehouseApplication.userId, userIds))
      .orderBy(desc(warehouseApplication.createdAt)),
    db
      .select({
        userId: sellerApplication.userId,
        code: sellerApplication.applicationNumber,
      })
      .from(sellerApplication)
      .where(inArray(sellerApplication.userId, userIds))
      .orderBy(desc(sellerApplication.createdAt)),
  ]);
  for (const row of [...warehouses, ...shops]) {
    if (row.userId && row.code && !codes.has(row.userId)) {
      codes.set(row.userId, row.code);
    }
  }
  return codes;
}

/**
 * Every customer of this seller, with their online orders. An online buyer
 * counts once an order is completed; `everyBuyer` takes the others as well,
 * for a due on a part of an order delivered before the rest.
 */
export async function loadCustomers(
  owner: Owner,
  { everyBuyer = false } = {},
): Promise<Customer[]> {
  const [manual, orders] = await Promise.all([
    db.query.warehousePosCustomer.findMany({
      where: and(
        posOwnerCondition(owner),
        eq(warehousePosCustomer.isDefault, false),
      ),
      orderBy: [desc(warehousePosCustomer.createdAt)],
    }),
    db
      .select({
        id: order.id,
        orderNumber: order.orderNumber,
        userId: order.userId,
        status: order.status,
        total: order.total,
        dueAmount: order.dueAmount,
        createdAt: order.createdAt,
        deliveredAt: order.deliveredAt,
        updatedAt: order.updatedAt,
        shippingName: order.shippingName,
        shippingPhone: order.shippingPhone,
        shippingAddress: order.shippingAddress,
        shippingArea: order.shippingArea,
        shippingCity: order.shippingCity,
      })
      .from(order)
      .where(orderOwnerCondition(owner))
      .orderBy(desc(order.createdAt)),
  ]);

  const ordersByBuyer = new Map<string, OrderRow[]>();
  for (const row of orders) {
    const list = ordersByBuyer.get(row.userId) ?? [];
    list.push(row as OrderRow);
    ordersByBuyer.set(row.userId, list);
  }

  const buyerIds = [...ordersByBuyer.keys()];
  const linkedIds = manual
    .map((row) => row.linkedUserId)
    .filter((id): id is string => !!id);
  const userIds = [...new Set([...buyerIds, ...linkedIds])];
  const buyers = new Map<string, BuyerInfo>();
  if (userIds.length > 0) {
    const rows = await db
      .select({
        id: user.id,
        name: user.name,
        role: user.role,
        phone: user.phoneNumber,
        shopName: user.shopName,
        warehouseName: user.warehouseName,
        warehouseSlug: user.warehouseSlug,
      })
      .from(user)
      .where(inArray(user.id, userIds));
    for (const row of rows) buyers.set(row.id, row);
  }
  const codes =
    owner.ownerType === "warehouse" ? await sellerCodes(buyerIds) : new Map();

  // Phone → online buyer, from the buyer's account and order contact phones.
  const buyerByPhone = new Map<string, string>();
  for (const [buyerId, list] of ordersByBuyer) {
    const phones = [
      buyers.get(buyerId)?.phone,
      ...list.map((o) => o.shippingPhone),
    ];
    for (const phone of phones) {
      const key = normalizePosPhone(phone);
      if (key && !buyerByPhone.has(key)) buyerByPhone.set(key, buyerId);
    }
  }

  const firstCompleted = (list: OrderRow[]) => {
    const dates = list
      .filter((row) => row.status === "delivered")
      .map((row) => (row.deliveredAt ?? row.updatedAt).getTime());
    return dates.length ? new Date(Math.min(...dates)) : null;
  };
  const businessName = (info: BuyerInfo | undefined) =>
    info?.role === "warehouse"
      ? info.warehouseName
      : info?.role === "shop_owner"
        ? info.shopName
        : null;

  const customers: Customer[] = [];
  const claimed = new Set<string>();
  for (const row of manual) {
    const buyerId =
      (row.linkedUserId && ordersByBuyer.has(row.linkedUserId)
        ? row.linkedUserId
        : null) ??
      buyerByPhone.get(normalizePosPhone(row.phone) ?? "") ??
      row.linkedUserId ??
      null;
    const list = buyerId ? (ordersByBuyer.get(buyerId) ?? []) : [];
    if (buyerId) claimed.add(buyerId);
    const info = buyerId ? buyers.get(buyerId) : undefined;
    const completed = firstCompleted(list);
    customers.push({
      key: `pos:${row.id}`,
      posId: row.id,
      userId: buyerId,
      code: manualCustomerCode(row.id),
      name: row.name,
      owner: businessName(info) ? (info?.name ?? null) : null,
      phone: row.phone,
      area: row.address,
      address: row.address,
      joinedAt:
        completed && completed < row.createdAt ? completed : row.createdAt,
      storeSlug: info?.role === "warehouse" ? info.warehouseSlug : null,
      orders: list,
    });
  }

  for (const [buyerId, list] of ordersByBuyer) {
    if (claimed.has(buyerId)) continue;
    const joinedAt = firstCompleted(list);
    // Only a completed online order makes an online buyer a customer.
    if (!joinedAt && !everyBuyer) continue;
    const info = buyers.get(buyerId);
    const latest = list[0];
    if (!latest) continue;
    const business = businessName(info);
    customers.push({
      key: `user:${buyerId}`,
      posId: null,
      userId: buyerId,
      code: codes.get(buyerId) ?? null,
      name: business || info?.name || latest.shippingName,
      owner: business ? (info?.name ?? null) : null,
      phone: info?.phone || latest.shippingPhone,
      area: joinParts([latest.shippingArea, latest.shippingCity]),
      address: joinParts([
        latest.shippingAddress,
        latest.shippingArea,
        latest.shippingCity,
      ]),
      joinedAt,
      storeSlug: info?.role === "warehouse" ? info.warehouseSlug : null,
      orders: list,
    });
  }
  return customers;
}

async function posSalesFor(owner: Owner, posIds: number[]) {
  if (posIds.length === 0) return [];
  return db
    .select({
      id: warehousePosSale.id,
      customerId: warehousePosSale.customerId,
      number: warehousePosSale.invoiceNo,
      total: warehousePosSale.total,
      paid: warehousePosSale.paid,
      due: warehousePosSale.due,
      status: warehousePosSale.status,
      createdAt: warehousePosSale.createdAt,
    })
    .from(warehousePosSale)
    .where(
      and(
        posSaleOwnerCondition(owner),
        inArray(warehousePosSale.customerId, posIds),
      ),
    )
    .orderBy(desc(warehousePosSale.createdAt));
}

const listInput = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  name: z.string().optional(),
  dateFrom: z.string().datetime().optional(),
});

const ORDER_DETAIL_BASE = {
  shop: "/dashboard/incoming-orders",
  warehouse: "/warehouse/dashboard/order-management",
} as const;

export const customerPagesRouter = {
  /** Customer list: ID, Name, Location, Orders (client 2026-12-12). */
  list: shopOrWarehousePermissionProcedure("shop_customers", "view", "contacts")
    .route({
      method: "POST",
      path: "/customer-page/list",
      tags: ["Customers"],
      summary:
        "Customer list for the retailer's or wholesaler's Customers page",
    })
    .input(listInput)
    .handler(async ({ context, input }) => {
      const owner = ownerScope(context.session.user);
      const customers = await loadCustomers(owner);
      const sales = await posSalesFor(
        owner,
        customers.flatMap((row) => (row.posId ? [row.posId] : [])),
      );
      const from = input.dateFrom ? new Date(input.dateFrom) : null;
      const inRange = (date: Date) => !from || date >= from;

      const rows = customers.map((row) => {
        const orders =
          row.orders.filter(
            (item) => item.status !== "cancelled" && inRange(item.createdAt),
          ).length +
          sales.filter(
            (sale) => sale.customerId === row.posId && inRange(sale.createdAt),
          ).length;
        return {
          key: row.key,
          code: row.code,
          name: row.name,
          phone: row.phone,
          location: row.area,
          orders,
          // Customers can't be deactivated yet, so all are active.
          status: "active" as const,
        };
      });

      const term = input.search?.toLowerCase();
      const filtered = rows
        .filter((row) => !from || row.orders > 0)
        .filter((row) => !input.status || row.status === input.status)
        .filter((row) => !input.name || row.key === input.name)
        .filter(
          (row) =>
            !term ||
            [row.name, row.code, row.phone, row.location].some((value) =>
              value?.toLowerCase().includes(term),
            ),
        )
        .sort((a, b) => b.orders - a.orders || a.name.localeCompare(b.name));

      return {
        customers: filtered,
        names: rows
          .map((row) => ({ value: row.key, label: row.name }))
          .sort((a, b) => a.label.localeCompare(b.label)),
      };
    }),

  /**
   * Finance > Receivable (client 2026-12-23): the customers who owe money,
   * the most first. Owed means delivered, as on the Balance Sheet; invoices
   * not delivered yet are a total of their own. Dues are paid with Pay on the
   * customer's page (user 2026-12-24).
   */
  receivables: shopOrWarehousePermissionProcedure(
    "shop_receivables",
    "view",
    "finance",
  )
    .route({
      method: "POST",
      path: "/customer-page/receivables",
      tags: ["Customers"],
      summary: "Customers who owe the retailer or wholesaler money",
    })
    .input(z.object({ search: z.string().trim().max(100).optional() }))
    .handler(async ({ context, input }) => {
      const owner = shopOrWarehouseOwnerScope(
        context.session.user,
        "finance",
      ) as Owner;
      const customers = await loadCustomers(owner, { everyBuyer: true });
      const orderIds = customers.flatMap((row) =>
        row.orders.map((item) => item.id),
      );
      const [invoices, balances, sales, [daybook], [returned]] =
        await Promise.all([
        orderIds.length
          ? db
              .select({
                id: invoice.id,
                orderId: invoice.orderId,
                number: invoice.invoiceNumber,
                deliveryStatus: invoice.deliveryStatus,
                deliveredAt: invoice.deliveredAt,
                createdAt: invoice.createdAt,
                total: invoice.grandTotal,
              })
              .from(invoice)
              .where(inArray(invoice.orderId, orderIds))
          : [],
        invoiceBalances(orderIds),
        db
          .select({
            id: warehousePosSale.id,
            customerId: warehousePosSale.customerId,
            number: warehousePosSale.invoiceNo,
            createdAt: warehousePosSale.createdAt,
            total: warehousePosSale.total,
            paid: warehousePosSale.paid,
            due: warehousePosSale.due,
          })
          .from(warehousePosSale)
          .where(
            and(
              posSaleOwnerCondition(owner),
              eq(warehousePosSale.status, "completed"),
            ),
          ),
        // A due sale entered in the Daybook has a name only, no customer.
        db
          .select({
            total: sql<string>`COALESCE(SUM(${journalLine.debit} - ${journalLine.credit}), 0)`,
          })
          .from(journalLine)
          .innerJoin(
            journalEntry,
            eq(journalLine.journalEntryId, journalEntry.id),
          )
          .where(
            and(
              eq(journalEntry.ownerId, owner.ownerId),
              eq(journalEntry.ownerType, owner.ownerType),
              eq(journalEntry.status, "posted"),
              eq(journalLine.accountCode, "1101-accounts-receivable"),
              notLike(journalEntry.journalNumber, "ORDF-%"),
              notLike(journalEntry.journalNumber, "WPOS-%"),
              notLike(journalEntry.journalNumber, "RPOS-%"),
            ),
          ),
        orderIds.length
          ? db
              .select({
                total: sql<string>`COALESCE(SUM(${orderReturn.settlementAmount}), 0)`,
              })
              .from(orderReturn)
              .where(
                and(
                  inArray(orderReturn.orderId, orderIds),
                  isNotNull(orderReturn.settlement),
                ),
              )
          : [],
      ]);

      const saleIds = sales.map((sale) => sale.id);
      const salePayments = saleIds.length
        ? await db
            .select({
              saleId: warehousePosPayment.saleId,
              paidAt: warehousePosPayment.paidAt,
            })
            .from(warehousePosPayment)
            .where(
              and(
                inArray(warehousePosPayment.saleId, saleIds),
                eq(warehousePosPayment.entryType, "payment"),
              ),
            )
        : [];
      const paidAtBySale = new Map<number, Date[]>();
      for (const row of salePayments) {
        const list = paidAtBySale.get(row.saleId) ?? [];
        list.push(row.paidAt);
        paidAtBySale.set(row.saleId, list);
      }
      const invoicesByOrder = new Map<number, typeof invoices>();
      for (const row of invoices) {
        const list = invoicesByOrder.get(row.orderId) ?? [];
        list.push(row);
        invoicesByOrder.set(row.orderId, list);
      }

      const round = (value: number) => Math.round(value * 100) / 100;
      let notDelivered = 0;
      // Paid before delivery, or goods returned after they were paid for. The
      // Balance Sheet takes this off what customers owe. A delivered invoice
      // is short of its total only by returns, so the returns' whole value
      // leaves the part that was already paid.
      let credit = toNumber(returned?.total);
      const rows = customers.flatMap((customer) => {
        const bills: UnpaidBill[] = [];
        const paidAt: Date[] = [];
        for (const item of customer.orders) {
          for (const row of invoicesByOrder.get(item.id) ?? []) {
            const balance = balances.get(row.id);
            if (!balance) continue;
            paidAt.push(...balance.payments.map((payment) => payment.date));
            if (row.deliveryStatus === "delivered") {
              if (balance.due > 0) {
                bills.push({
                  kind: "invoice",
                  id: row.id,
                  number: row.number,
                  date: row.deliveredAt ?? row.createdAt,
                  orderNumber: item.orderNumber,
                  total: toNumber(row.total),
                  returned: balance.returned,
                  paid: balance.paid,
                  due: balance.due,
                });
              }
              credit += balance.paid + balance.due - toNumber(row.total);
            } else {
              credit += balance.paid;
              // "returned" is a cancelled invoice.
              if (
                item.status !== "cancelled" &&
                row.deliveryStatus !== "returned"
              ) {
                notDelivered += balance.due;
              }
            }
          }
        }
        if (customer.posId !== null) {
          for (const sale of sales) {
            if (sale.customerId !== customer.posId) continue;
            if (toNumber(sale.due) > 0) {
              bills.push({
                kind: "pos",
                id: sale.id,
                number: sale.number,
                date: sale.createdAt,
                orderNumber: null,
                total: toNumber(sale.total),
                returned: 0,
                paid: toNumber(sale.paid),
                due: toNumber(sale.due),
              });
            }
            paidAt.push(...(paidAtBySale.get(sale.id) ?? []));
          }
        }
        if (bills.length === 0) return [];
        return [
          {
            key: customer.key,
            code: customer.code,
            name: customer.name,
            phone: customer.phone,
            invoices: bills.length,
            due: round(bills.reduce((sum, bill) => sum + bill.due, 0)),
            // The oldest first: the one to collect first.
            bills: bills.sort((a, b) => a.date.getTime() - b.date.getTime()),
            lastPaymentAt: paidAt.length
              ? new Date(Math.max(...paidAt.map((date) => date.getTime())))
              : null,
          },
        ];
      });

      const term = input.search?.toLowerCase();
      return {
        customers: rows
          .filter(
            (row) =>
              !term ||
              [row.name, row.code, row.phone].some((value) =>
                value?.toLowerCase().includes(term),
              ),
          )
          .sort((a, b) => b.due - a.due || a.name.localeCompare(b.name)),
        summary: {
          customers: rows.length,
          invoices: rows.reduce((sum, row) => sum + row.invoices, 0),
          due: round(rows.reduce((sum, row) => sum + row.due, 0)),
          notDelivered: round(notDelivered),
          credit: round(credit),
          daybook: round(toNumber(daybook?.total)),
        },
      };
    }),

  /** Customer detail in the client's section order (2026-12-12). */
  detail: shopOrWarehousePermissionProcedure(
    "shop_customers",
    "view",
    "contacts",
  )
    .route({
      method: "POST",
      path: "/customer-page/detail",
      tags: ["Customers"],
      summary:
        "Customer detail for the retailer's or wholesaler's Customers page",
    })
    .input(z.object({ key: z.string().min(3).max(200) }))
    .handler(async ({ context, input }) => {
      const owner = ownerScope(context.session.user);
      const customers = await loadCustomers(owner, { everyBuyer: true });
      const customer = customers.find((row) => row.key === input.key);
      if (!customer) {
        throw new ORPCError("NOT_FOUND", { message: "Customer not found" });
      }

      const orderIds = customer.orders.map((row) => row.id);
      const [sales, itemCounts, invoices, payments] = await Promise.all([
        posSalesFor(owner, customer.posId ? [customer.posId] : []),
        orderIds.length
          ? db
              .select({ orderId: orderItem.orderId, items: count() })
              .from(orderItem)
              .where(inArray(orderItem.orderId, orderIds))
              .groupBy(orderItem.orderId)
          : [],
        orderIds.length
          ? db
              .select({
                id: invoice.id,
                orderId: invoice.orderId,
                number: invoice.invoiceNumber,
                total: invoice.grandTotal,
              })
              .from(invoice)
              .where(inArray(invoice.orderId, orderIds))
              .orderBy(invoice.createdAt, invoice.id)
          : [],
        orderIds.length
          ? db
              .select({
                id: payment.id,
                orderId: payment.orderId,
                amount: payment.amount,
                createdAt: payment.createdAt,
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
              )
          : [],
      ]);

      const saleIds = sales.map((sale) => sale.id);
      const saleItemCounts = saleIds.length
        ? await db
            .select({ saleId: warehousePosSaleItem.saleId, items: count() })
            .from(warehousePosSaleItem)
            .where(inArray(warehousePosSaleItem.saleId, saleIds))
            .groupBy(warehousePosSaleItem.saleId)
        : [];
      // Each counter payment and each later one is its own row (2026-12-18).
      const salePayments = saleIds.length
        ? await db
            .select({
              id: warehousePosPayment.id,
              saleId: warehousePosPayment.saleId,
              entryType: warehousePosPayment.entryType,
              reversesPaymentId: warehousePosPayment.reversesPaymentId,
              amount: warehousePosPayment.amount,
              paidAt: warehousePosPayment.paidAt,
              transactionRef: warehousePosPayment.transactionRef,
            })
            .from(warehousePosPayment)
            .where(inArray(warehousePosPayment.saleId, saleIds))
        : [];
      const reversedIds = new Set(
        salePayments.flatMap((row) =>
          row.entryType === "reversal" && row.reversesPaymentId
            ? [row.reversesPaymentId]
            : [],
        ),
      );
      const livePayments = salePayments.filter(
        (row) => row.entryType === "payment" && !reversedIds.has(row.id),
      );
      const salesWithPayments = new Set(livePayments.map((row) => row.saleId));
      const saleItemsBySale = new Map(
        saleItemCounts.map((row) => [row.saleId, Number(row.items)]),
      );
      const itemsByOrder = new Map(
        itemCounts.map((row) => [row.orderId, Number(row.items)]),
      );
      const invoicesByOrder = new Map<number, InvoiceLink[]>();
      for (const row of invoices) {
        const list = invoicesByOrder.get(row.orderId) ?? [];
        list.push({ kind: "invoice", id: row.id, number: row.number });
        invoicesByOrder.set(row.orderId, list);
      }
      const numberByOrder = new Map(
        customer.orders.map((row) => [row.id, row.orderNumber]),
      );

      const live = customer.orders.filter((row) => row.status !== "cancelled");
      const billed = (row: OrderRow) =>
        BILLED_STATUSES.has(row.status) || invoicesByOrder.has(row.id);
      // What is owed is what is left on the invoices issued so far, the
      // figure the buyer's supplier page and both Pay forms use (2026-12-18).
      // An order billed with no invoice (an older consumer order) owes its
      // own due; one not billed yet owes nothing.
      const invoiceDues = await orderInvoiceDues(db, orderIds);
      const orderDue = (row: OrderRow): number | null => {
        const dues = invoiceDues.get(row.id);
        if (dues && dues.length > 0) {
          return (
            Math.round(dues.reduce((sum, item) => sum + item.due, 0) * 100) /
            100
          );
        }
        return billed(row) ? toNumber(row.dueAmount) : null;
      };
      const purchases = [
        ...customer.orders.map((row) => ({
          id: `o${row.id}`,
          number: row.orderNumber,
          date: row.createdAt,
          items: itemsByOrder.get(row.id) ?? 0,
          amount: toNumber(row.total),
          due: orderDue(row),
          cancelled: row.status === "cancelled",
          // What customer Pay records against (client 2026-12-18).
          pay: { kind: "order" as "order" | "pos", id: row.id },
          href: `${ORDER_DETAIL_BASE[owner.ownerType]}/${row.id}` as
            | string
            | null,
          invoices: invoicesByOrder.get(row.id) ?? [],
        })),
        ...sales.map((sale) => ({
          id: `s${sale.id}`,
          number: sale.number,
          date: sale.createdAt,
          items: saleItemsBySale.get(sale.id) ?? 0,
          amount: toNumber(sale.total),
          due: toNumber(sale.due) as number | null,
          cancelled: sale.status !== "completed",
          pay: { kind: "pos" as "order" | "pos", id: sale.id },
          href: null as string | null,
          // The POS receipt is the invoice; it opens in the same viewer.
          invoices: [
            { kind: "pos", id: sale.id, number: sale.number },
          ] as InvoiceLink[],
        })),
      ].sort((a, b) => b.date.getTime() - a.date.getTime());

      // One row per invoice a payment covered (client 2026-12-15).
      const invoiceById = new Map(
        invoices.map((row) => [
          row.id,
          { kind: "invoice", id: row.id, number: row.number } as InvoiceLink,
        ]),
      );
      const splitInvoicesByOrder = new Map<number, SplitInvoice[]>();
      for (const row of invoices) {
        const list = splitInvoicesByOrder.get(row.orderId) ?? [];
        list.push({ id: row.id, total: toNumber(row.total) });
        splitInvoicesByOrder.set(row.orderId, list);
      }
      // A payment's recorded share per invoice wins over the oldest-first
      // split, as on the buyer's supplier page (2026-12-18).
      const allocations = payments.length
        ? await db
            .select({
              paymentId: paymentAllocation.paymentId,
              invoiceId: paymentAllocation.invoiceId,
              amount: paymentAllocation.amount,
            })
            .from(paymentAllocation)
            .where(
              inArray(
                paymentAllocation.paymentId,
                payments.map((row) => row.id),
              ),
            )
        : [];
      const allocationsByPayment = new Map<number, PaymentPiece[]>();
      for (const row of allocations) {
        if (!invoiceById.has(row.invoiceId)) continue;
        const list = allocationsByPayment.get(row.paymentId) ?? [];
        list.push({ invoiceId: row.invoiceId, amount: toNumber(row.amount) });
        allocationsByPayment.set(row.paymentId, list);
      }
      const pieces = splitPaymentsByInvoice(
        payments.map((row) => ({
          id: row.id,
          orderId: row.orderId,
          amount: toNumber(row.amount),
          date: row.completedAt ?? row.createdAt,
        })),
        splitInvoicesByOrder,
        allocationsByPayment,
      );
      const paymentRows = [
        ...payments.flatMap((row) =>
          (pieces.get(row.id) ?? []).map((piece) => {
            const link =
              piece.invoiceId == null ? null : invoiceById.get(piece.invoiceId);
            return {
              id: `p${row.id}-${piece.invoiceId ?? "none"}`,
              /** Rows of one payment share this; the header counts these. */
              paymentId: `p${row.id}`,
              // At most one invoice per row now; still a list for the viewer.
              invoices: link ? [link] : [],
              orderNumber: row.orderId
                ? (numberByOrder.get(row.orderId) ?? null)
                : null,
              date: row.completedAt ?? row.createdAt,
              amount: piece.amount,
              reference: row.referenceNo || row.transactionId || null,
            };
          }),
        ),
        // A POS sale's payments; its receipt is the invoice.
        ...livePayments.flatMap((row) => {
          const sale = sales.find((item) => item.id === row.saleId);
          if (!sale) return [];
          return [
            {
              id: `sp${row.id}`,
              paymentId: `sp${row.id}`,
              invoices: [
                { kind: "pos", id: sale.id, number: sale.number },
              ] as InvoiceLink[],
              orderNumber: null as string | null,
              date: row.paidAt,
              amount: toNumber(row.amount),
              reference: (row.transactionRef || null) as string | null,
            },
          ];
        }),
        // An older sale with no payment rows: its paid amount as one row.
        ...sales
          .filter(
            (sale) =>
              toNumber(sale.paid) > 0 && !salesWithPayments.has(sale.id),
          )
          .map((sale) => ({
            id: `s${sale.id}`,
            paymentId: `s${sale.id}`,
            invoices: [
              { kind: "pos", id: sale.id, number: sale.number },
            ] as InvoiceLink[],
            orderNumber: null as string | null,
            date: sale.createdAt,
            amount: toNumber(sale.paid),
            reference: null as string | null,
          })),
      ].sort((a, b) => b.date.getTime() - a.date.getTime());

      // Balance and Due are what is owed now, as on Receivable. The rows
      // above also show what is due on goods still on their way.
      const due =
        (await deliveredDue(orderIds)) +
        sales.reduce((sum, sale) => sum + toNumber(sale.due), 0);
      const roundedDue = Math.round(due * 100) / 100;

      return {
        customer: {
          key: customer.key,
          editable: customer.posId !== null,
          posId: customer.posId,
          code: customer.code,
          name: customer.name,
          owner: customer.owner,
          phone: customer.phone,
          area: customer.area,
          address: customer.address,
          joinedAt: customer.joinedAt,
          storeSlug: customer.storeSlug,
          status: "active" as const,
          // What the customer owes shows as a negative balance (client mock).
          balance: roundedDue > 0 ? -roundedDue : 0,
        },
        summary: {
          totalOrders: customer.orders.length + sales.length,
          pending: customer.orders.filter((row) =>
            OPEN_STATUSES.has(row.status),
          ).length,
          cancelled: customer.orders.filter((row) => row.status === "cancelled")
            .length,
          sales:
            live.reduce((sum, row) => sum + toNumber(row.total), 0) +
            sales.reduce((sum, sale) => sum + toNumber(sale.total), 0),
          due: roundedDue,
        },
        purchases,
        payments: paymentRows,
      };
    }),

  /**
   * What the customer Pay form lists for an online order (client
   * 2026-12-18): its invoices with what is due on each.
   */
  payOptions: shopOrWarehousePermissionProcedure(
    "shop_customers",
    "view",
    "contacts",
  )
    .route({
      method: "POST",
      path: "/customer-page/pay-options",
      tags: ["Customers"],
      summary: "An order's due invoices for customer Pay",
    })
    .input(z.object({ orderId: z.number().int().positive() }))
    .handler(async ({ context, input }) => {
      try {
        return await customerOrderPayOptions(
          db,
          payScope(context.session.user),
          input.orderId,
        );
      } catch (error) {
        throw new ORPCError("NOT_FOUND", {
          message: error instanceof Error ? error.message : "Order not found",
        });
      }
    }),

  /**
   * Record a payment a customer made (client 2026-12-18): on an online
   * order's invoices, or on a walk-in sale. Online or offline customer alike.
   */
  pay: shopOrWarehousePermissionProcedure(
    "shop_customers",
    "update",
    "contacts",
  )
    .route({
      method: "POST",
      path: "/customer-page/pay",
      tags: ["Customers"],
      summary: "Record a customer's payment",
    })
    .input(
      z.object({
        kind: z.enum(["order", "pos"]),
        id: z.number().int().positive(),
        invoiceIds: z.array(z.number().int().positive()).max(50).default([]),
        amount: z.number().positive(),
        idempotencyKey: z.string().min(8).max(80),
        paymentAccountId: z.number().int().positive(),
        paymentDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .nullable(),
        paymentMethod: z.enum(["cash", "bank"]),
      }),
    )
    .handler(async ({ context, input }) => {
      const scope = payScope(context.session.user);
      try {
        const recorded = await db.transaction((tx) =>
          input.kind === "order"
            ? payCustomerOrder(tx, scope, { ...input, orderId: input.id })
            : payCustomerSale(tx, scope, { ...input, saleId: input.id }),
        );
        return {
          success: true,
          payment: { id: recorded.id as number, billNo: recorded.billNo ?? null },
        };
      } catch (error) {
        throw new ORPCError("BAD_REQUEST", {
          message: error instanceof Error ? error.message : "Payment failed",
        });
      }
    }),

  /** Edit a hand-added customer's name, phone and address. */
  update: shopOrWarehousePermissionProcedure(
    "shop_customers",
    "update",
    "contacts",
  )
    .route({
      method: "POST",
      path: "/customer-page/update",
      tags: ["Customers"],
      summary: "Edit a hand-added customer",
    })
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().trim().min(2).max(150),
        phone: z.string().trim().min(7).max(30),
        address: z.string().trim().max(500).optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const owner = ownerScope(context.session.user);
      const [updated] = await db
        .update(warehousePosCustomer)
        .set({
          name: input.name,
          phone: input.phone,
          normalizedPhone: normalizePosPhone(input.phone),
          address: input.address || null,
        })
        .where(
          and(
            eq(warehousePosCustomer.id, input.id),
            posOwnerCondition(owner),
            eq(warehousePosCustomer.isDefault, false),
          ),
        )
        .returning({ id: warehousePosCustomer.id });
      if (!updated) {
        throw new ORPCError("NOT_FOUND", { message: "Customer not found" });
      }
      return { success: true };
    }),
};
