import { db } from "@bikalpo-project/db";
import {
  dayClose,
  deliveryGroupInvoice,
  estimate,
  expense,
  financeAccount,
  financePaymentAccount,
  financialLedger,
  invoice,
  order,
  orderReturn,
  payment,
  purchase,
  purchaseEvent,
  user,
  warehouseDueCollection,
  warehousePosPayment,
  warehousePosSale,
} from "@bikalpo-project/db/schema";
import {
  and,
  count,
  desc,
  eq,
  exists,
  gt,
  gte,
  inArray,
  isNotNull,
  lt,
  ne,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import { BUYER_PROVIDERS } from "../routers/helpers/buyer-payment-reference";
import { dhakaDateString } from "../utils/date";
import { SELLER_RECORDED_PROVIDER } from "./customer-pay";
import {
  type DaybookFlow,
  DISCREPANCY_ACCOUNT_CODE,
  dayCloseDifference,
  dayCloseNumber,
  dhakaDayRange,
  ledgerEvents,
} from "./daybook-day";
import {
  normalizeAccountName,
  pickPrimaryPayment,
} from "./finance-account-groups";
import {
  ensurePosPaymentAccount,
  resolveOwnerPostingAccounts,
} from "./owner-finance-accounts";

/**
 * The Daybook (client Daybook.pdf, 2026-12-22): today's real figures of one
 * business, what other people did, and closing the day.
 */

export type DaybookOwner = {
  ownerId: string;
  ownerType: "shop" | "warehouse";
};

type Range = { end: Date; start: Date };

const toNumber = (value: string | number | null | undefined) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};
const round = (value: number) => Math.round(value * 100) / 100;
const sum = <T>(rows: T[], pick: (row: T) => number) =>
  round(rows.reduce((total, row) => total + pick(row), 0));

const within = (column: PgColumn, range: Range) =>
  and(gte(column, range.start), lt(column, range.end)) as SQL;

/** Orders this business sells: a shop's consumer orders, a wholesaler's all. */
const soldBy = ({ ownerId, ownerType }: DaybookOwner) =>
  (ownerType === "shop"
    ? and(eq(order.shopId, ownerId), eq(order.orderType, "b2c"))
    : eq(order.warehouseId, ownerId)) as SQL;

const CLOSED_ORDERS = ["cancelled", "returned"] as const;

async function businessInfo({ ownerId, ownerType }: DaybookOwner) {
  const [[owner], [staff]] = await Promise.all([
    db
      .select({
        name: user.name,
        shopName: user.shopName,
        warehouseName: user.warehouseName,
      })
      .from(user)
      .where(eq(user.id, ownerId))
      .limit(1),
    db
      .select({ total: count() })
      .from(user)
      .where(
        and(
          eq(ownerType === "shop" ? user.shopId : user.warehouseId, ownerId),
          ne(user.id, ownerId),
          inArray(user.role, ["shop_staff", "salesman", "deliveryman"]),
          sql`${user.banned} IS NOT TRUE`,
        ),
      ),
  ]);
  return {
    name:
      (ownerType === "shop" ? owner?.shopName : owner?.warehouseName) ||
      owner?.name ||
      "My business",
    staffCount: Number(staff?.total ?? 0),
  };
}

async function ordersToday(owner: DaybookOwner, range: Range) {
  const [row] = await db
    .select({
      amount: sql<string>`COALESCE(SUM(${order.total}), 0)`,
      total: count(),
    })
    .from(order)
    .where(
      and(
        soldBy(owner),
        within(order.createdAt, range),
        ne(order.status, "cancelled"),
      ),
    );
  return { amount: toNumber(row?.amount), count: Number(row?.total ?? 0) };
}

/**
 * Sales as the Sales page counts them: POS sales, plus invoices (wholesaler)
 * or delivered consumer orders (retailer). Cancelled and returned ones out.
 */
async function salesToday(owner: DaybookOwner, range: Range) {
  const posOwner =
    owner.ownerType === "shop"
      ? eq(warehousePosSale.shopId, owner.ownerId)
      : eq(warehousePosSale.warehouseId, owner.ownerId);
  const [[pos], [invoiced]] = await Promise.all([
    db
      .select({
        amount: sql<string>`COALESCE(SUM(${warehousePosSale.total}), 0)`,
      })
      .from(warehousePosSale)
      .where(
        and(
          posOwner,
          eq(warehousePosSale.status, "completed"),
          within(warehousePosSale.createdAt, range),
        ),
      ),
    db
      .select({ amount: sql<string>`COALESCE(SUM(${invoice.grandTotal}), 0)` })
      .from(invoice)
      .innerJoin(order, eq(invoice.orderId, order.id))
      .where(
        and(
          soldBy(owner),
          ne(invoice.deliveryStatus, "returned"),
          owner.ownerType === "shop"
            ? and(
                eq(order.status, "delivered"),
                within(invoice.deliveredAt, range),
              )
            : and(
                eq(order.orderType, "b2b"),
                notInArray(order.status, [...CLOSED_ORDERS]),
                within(invoice.createdAt, range),
              ),
        ),
      ),
  ]);
  return toNumber(pos?.amount) + toNumber(invoiced?.amount);
}

/** Orders placed with suppliers and purchases entered by hand. */
async function purchasesToday(owner: DaybookOwner, range: Range) {
  const [[orders], [manual], [delivered]] = await Promise.all([
    db
      .select({ amount: sql<string>`COALESCE(SUM(${order.total}), 0)` })
      .from(order)
      .where(
        and(
          eq(order.userId, owner.ownerId),
          within(order.createdAt, range),
          notInArray(order.status, [...CLOSED_ORDERS]),
        ),
      ),
    db
      .select({
        amount: sql<string>`COALESCE(SUM(${purchase.total}), 0)`,
        due: sql<string>`COALESCE(SUM(${purchase.dueAmount}), 0)`,
      })
      .from(purchase)
      .where(
        and(
          eq(purchase.warehouseId, owner.ownerId),
          eq(purchase.ownerType, owner.ownerType),
          within(purchase.createdAt, range),
          ne(purchase.status, "cancelled"),
        ),
      ),
    // Supplier invoices delivered today and still unpaid.
    db
      .select({ due: sql<string>`COALESCE(SUM(${invoice.dueAmount}), 0)` })
      .from(invoice)
      .innerJoin(order, eq(invoice.orderId, order.id))
      .where(
        and(
          eq(order.userId, owner.ownerId),
          within(invoice.deliveredAt, range),
          ne(invoice.deliveryStatus, "returned"),
        ),
      ),
  ]);
  return {
    openBills: toNumber(manual?.due) + toNumber(delivered?.due),
    total: toNumber(orders?.amount) + toNumber(manual?.amount),
  };
}

/** Operating expenses of the day, by the same rule as Profit & Loss. */
async function expensesToday(owner: DaybookOwner, date: string, range: Range) {
  const [[expenses], posted] = await Promise.all([
    db
      .select({ amount: sql<string>`COALESCE(SUM(${expense.amount}), 0)` })
      .from(expense)
      .where(
        and(
          eq(expense.ownerId, owner.ownerId),
          eq(expense.ownerType, owner.ownerType),
          eq(expense.isVoided, false),
          eq(expense.paymentDate, date),
        ),
      ),
    db
      .select({
        amount: financialLedger.amount,
        direction: financialLedger.direction,
      })
      .from(financialLedger)
      .innerJoin(
        financeAccount,
        eq(financialLedger.referenceId, financeAccount.id),
      )
      .where(
        and(
          eq(financialLedger.ownerId, owner.ownerId),
          eq(financialLedger.ownerType, owner.ownerType),
          eq(financialLedger.entryType, "adjustment"),
          eq(financialLedger.referenceType, "adjustment"),
          eq(financeAccount.ownerId, owner.ownerId),
          eq(financeAccount.ownerType, owner.ownerType),
          eq(financeAccount.profitAndLossLine, "operating_expenses"),
          // The account's own row; the cash side has "Accounts:" instead.
          sql`${financialLedger.description} ILIKE '%| Account: %'`,
          sql`(${financialLedger.description} ILIKE 'Money In%' OR ${financialLedger.description} ILIKE 'Money Out%' OR ${financialLedger.description} ILIKE 'Bill due%' OR ${financialLedger.description} ILIKE 'Bill paid%')`,
          within(financialLedger.createdAt, range),
        ),
      ),
  ]);
  return (
    toNumber(expenses?.amount) +
    sum(posted, (row) =>
      row.direction === "debit" ? toNumber(row.amount) : -toNumber(row.amount),
    )
  );
}

export type DaybookTransaction = {
  amount: number;
  at: Date;
  flow: DaybookFlow;
  hasTime: boolean;
  key: string;
  label: string;
  /** Money a customer paid: the day's Collection. */
  collection: boolean;
  reference: string | null;
};

/** Payments on platform orders and by-hand purchases, both directions. */
async function paymentTransactions(owner: DaybookOwner, range: Range) {
  const rows = await db
    .select({
      amount: payment.amount,
      at: payment.completedAt,
      entryType: payment.entryType,
      id: payment.id,
      orderId: payment.orderId,
      orderNumber: order.orderNumber,
      buyerId: order.userId,
      purchaseNumber: purchase.purchaseNumber,
      purchaseOwnerId: purchase.warehouseId,
    })
    .from(payment)
    .leftJoin(order, eq(payment.orderId, order.id))
    .leftJoin(purchase, eq(payment.purchaseId, purchase.id))
    .where(
      and(
        isNotNull(payment.completedAt),
        within(payment.completedAt, range),
        inArray(payment.status, [
          "completed",
          "partially_refunded",
          "refunded",
        ]),
        or(
          eq(order.userId, owner.ownerId),
          soldBy(owner),
          and(
            eq(purchase.warehouseId, owner.ownerId),
            eq(purchase.ownerType, owner.ownerType),
          ),
        ),
      ),
    );
  return rows.map((row): DaybookTransaction => {
    const isBuyer =
      row.buyerId === owner.ownerId || row.purchaseOwnerId === owner.ownerId;
    const isRefund = row.entryType === "refund";
    return {
      amount: toNumber(row.amount),
      at: row.at as Date,
      collection: !isBuyer && !isRefund,
      flow: isBuyer === isRefund ? "in" : "out",
      hasTime: true,
      key: `payment:${row.id}`,
      label: `${isBuyer ? "Supplier" : "Customer"} ${isRefund ? "refund" : "payment"}`,
      reference: row.orderNumber ?? row.purchaseNumber ?? null,
    };
  });
}

async function posTransactions(owner: DaybookOwner, range: Range) {
  const rows = await db
    .select({
      amount: warehousePosPayment.amount,
      at: warehousePosPayment.paidAt,
      entryType: warehousePosPayment.entryType,
      id: warehousePosPayment.id,
      invoiceNo: warehousePosSale.invoiceNo,
    })
    .from(warehousePosPayment)
    .innerJoin(
      warehousePosSale,
      eq(warehousePosPayment.saleId, warehousePosSale.id),
    )
    .where(
      and(
        owner.ownerType === "shop"
          ? eq(warehousePosSale.shopId, owner.ownerId)
          : eq(warehousePosSale.warehouseId, owner.ownerId),
        ne(warehousePosPayment.paymentMethod, "due"),
        within(warehousePosPayment.paidAt, range),
      ),
    );
  return rows.map((row): DaybookTransaction => {
    const reversal = row.entryType === "reversal";
    return {
      amount: Math.abs(toNumber(row.amount)),
      at: row.at,
      collection: true,
      flow: reversal ? "out" : "in",
      hasTime: true,
      key: `pos:${row.id}`,
      label: reversal ? "POS sale cancelled" : "POS sale",
      reference: row.invoiceNo,
    };
  });
}

/**
 * Money taken by hand on an order that has no payment row: a rider's
 * collection, a due collected on the Sales page, and a consumer order the
 * shop completed as paid.
 */
async function handCollections(owner: DaybookOwner, range: Range) {
  const paidOrder = exists(
    db
      .select({ one: sql`1` })
      .from(payment)
      .where(
        and(eq(payment.orderId, order.id), eq(payment.status, "completed")),
      ),
  );
  const riderPaid = exists(
    db
      .select({ one: sql`1` })
      .from(deliveryGroupInvoice)
      .where(
        and(
          eq(deliveryGroupInvoice.invoiceId, invoice.id),
          gt(deliveryGroupInvoice.amountCollected, "0"),
        ),
      ),
  );
  const [riders, dues, completed] = await Promise.all([
    db
      .select({
        amount: deliveryGroupInvoice.amountCollected,
        at: deliveryGroupInvoice.deliveredAt,
        id: deliveryGroupInvoice.id,
        invoiceNo: invoice.invoiceNumber,
      })
      .from(deliveryGroupInvoice)
      .innerJoin(invoice, eq(deliveryGroupInvoice.invoiceId, invoice.id))
      .innerJoin(order, eq(invoice.orderId, order.id))
      .where(
        and(
          soldBy(owner),
          gt(deliveryGroupInvoice.amountCollected, "0"),
          within(deliveryGroupInvoice.deliveredAt, range),
          sql`NOT ${paidOrder}`,
        ),
      ),
    owner.ownerType === "warehouse"
      ? db
          .select({
            amount: warehouseDueCollection.amount,
            at: warehouseDueCollection.collectedAt,
            id: warehouseDueCollection.id,
            invoiceNo: invoice.invoiceNumber,
          })
          .from(warehouseDueCollection)
          .leftJoin(invoice, eq(warehouseDueCollection.invoiceId, invoice.id))
          .where(
            and(
              eq(warehouseDueCollection.warehouseId, owner.ownerId),
              within(warehouseDueCollection.collectedAt, range),
            ),
          )
      : [],
    owner.ownerType === "shop"
      ? db
          .select({
            amount: invoice.grandTotal,
            at: invoice.deliveredAt,
            id: invoice.id,
            invoiceNo: invoice.invoiceNumber,
          })
          .from(invoice)
          .innerJoin(order, eq(invoice.orderId, order.id))
          .where(
            and(
              soldBy(owner),
              ne(invoice.paymentStatus, "unpaid"),
              ne(invoice.deliveryStatus, "returned"),
              within(invoice.deliveredAt, range),
              sql`NOT ${paidOrder}`,
              sql`NOT ${riderPaid}`,
            ),
          )
      : [],
  ]);
  const line =
    (source: string, label: string) =>
    (row: {
      amount: string;
      at: Date | null;
      id: number;
      invoiceNo: string | null;
    }): DaybookTransaction => ({
      amount: toNumber(row.amount),
      at: row.at as Date,
      collection: true,
      flow: "in",
      hasTime: true,
      key: `${source}:${row.id}`,
      label,
      reference: row.invoiceNo,
    });
  return [
    ...riders.map(line("rider", "Collected on delivery")),
    ...dues.map(line("due", "Due collected")),
    ...completed.map(line("invoice", "Customer payment")),
  ];
}

async function ledgerToday(owner: DaybookOwner, range: Range) {
  const rows = await db
    .select({
      amount: financialLedger.amount,
      createdAt: financialLedger.createdAt,
      description: financialLedger.description,
      direction: financialLedger.direction,
      entryType: financialLedger.entryType,
      id: financialLedger.id,
    })
    .from(financialLedger)
    .where(
      and(
        eq(financialLedger.ownerId, owner.ownerId),
        eq(financialLedger.ownerType, owner.ownerType),
        within(financialLedger.createdAt, range),
      ),
    )
    .orderBy(financialLedger.id);
  return ledgerEvents(rows);
}

type Client = Pick<typeof db, "select">;

/** The owner's Cash on Hand rows; two with that name count as one. */
async function cashAccounts(client: Client, owner: DaybookOwner) {
  const rows = await client
    .select()
    .from(financePaymentAccount)
    .where(
      and(
        eq(financePaymentAccount.ownerId, owner.ownerId),
        eq(financePaymentAccount.ownerType, owner.ownerType),
        eq(financePaymentAccount.isActive, true),
      ),
    );
  const cashOnHand = rows.filter(
    (row) =>
      row.type === "cash" &&
      // By its code too: the owner can rename it.
      (row.code === "1001-cash-on-hand" ||
        normalizeAccountName(row.name) === "cash on hand"),
  );
  return { cashOnHand, rows };
}

/** Today's work still waiting. A warning only: the day can close anyway. */
async function validationChecks(owner: DaybookOwner) {
  const seller = soldBy(owner);
  const [[orders], [failed], [payments], [returns]] = await Promise.all([
    db
      .select({ total: count() })
      .from(order)
      .where(and(seller, eq(order.status, "pending"))),
    db
      .select({ total: count() })
      .from(invoice)
      .innerJoin(order, eq(invoice.orderId, order.id))
      .where(
        and(
          seller,
          eq(invoice.deliveryStatus, "failed"),
          notInArray(order.status, [...CLOSED_ORDERS]),
        ),
      ),
    db
      .select({ total: count() })
      .from(payment)
      .innerJoin(order, eq(payment.orderId, order.id))
      .where(
        and(
          seller,
          eq(payment.status, "pending"),
          notInArray(order.status, [...CLOSED_ORDERS]),
        ),
      ),
    db
      .select({ total: count() })
      .from(orderReturn)
      .innerJoin(order, eq(orderReturn.orderId, order.id))
      .where(
        and(
          seller,
          eq(orderReturn.requestedByBuyer, true),
          eq(orderReturn.status, "pending"),
        ),
      ),
  ]);
  return {
    failedDeliveries: Number(failed?.total ?? 0),
    paymentsToConfirm: Number(payments?.total ?? 0),
    pendingOrders: Number(orders?.total ?? 0),
    returnsToAccept: Number(returns?.total ?? 0),
  };
}

export async function loadDaybook(owner: DaybookOwner, now = new Date()) {
  const date = dhakaDateString(now);
  const range = dhakaDayRange(date);
  const yesterday: Range = {
    end: range.start,
    start: new Date(range.start.getTime() - 24 * 60 * 60 * 1000),
  };
  const [
    business,
    orders,
    sales,
    purchases,
    expenses,
    payments,
    pos,
    collections,
    ledger,
    accounts,
    checks,
    yesterdaySales,
    yesterdayPurchases,
    yesterdayLedger,
  ] = await Promise.all([
    businessInfo(owner),
    ordersToday(owner, range),
    salesToday(owner, range),
    purchasesToday(owner, range),
    expensesToday(owner, date, range),
    paymentTransactions(owner, range),
    posTransactions(owner, range),
    handCollections(owner, range),
    ledgerToday(owner, range),
    cashAccounts(db, owner),
    validationChecks(owner),
    salesToday(owner, yesterday),
    purchasesToday(owner, yesterday),
    ledgerToday(owner, yesterday),
  ]);

  const transactions: DaybookTransaction[] = [
    ...payments,
    ...pos,
    ...collections,
    ...ledger.map(({ kind, ...event }) => ({
      ...event,
      collection:
        event.flow === "in" && (kind === "sale" || kind === "customer_advance"),
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  const ledgerTotal = (kinds: string[], flow?: DaybookFlow, events = ledger) =>
    sum(
      events.filter(
        (event) => kinds.includes(event.kind) && (!flow || event.flow === flow),
      ),
      (event) => event.amount,
    );
  const balance = (type: "bank" | "cash" | "mobile_banking") =>
    sum(
      accounts.rows.filter((row) => row.type === type),
      (row) => toNumber(row.currentBalance),
    );
  const cash = balance("cash");
  const bank = balance("bank");
  const online = balance("mobile_banking");

  return {
    business,
    date,
    updatedAt: now,
    orders,
    sales: round(sales + ledgerTotal(["sale"])),
    purchases: round(purchases.total + ledgerTotal(["purchase"])),
    financialPosition: {
      bank,
      cash,
      online,
      total: round(cash + bank + online),
    },
    transactions,
    checks,
    day: {
      collection: sum(
        transactions.filter((row) => row.collection),
        (row) => (row.flow === "out" ? -row.amount : row.amount),
      ),
      expense: round(expenses),
      openBill: round(
        purchases.openBills + ledgerTotal(["bill", "purchase"], "none"),
      ),
    },
    systemCash: sum(accounts.cashOnHand, (row) => toNumber(row.currentBalance)),
    yesterday: {
      purchases: round(
        yesterdayPurchases.total +
          ledgerTotal(["purchase"], undefined, yesterdayLedger),
      ),
      sales: round(
        yesterdaySales + ledgerTotal(["sale"], undefined, yesterdayLedger),
      ),
    },
  };
}

export type NotificationTarget =
  | "estimate_received"
  | "estimate_sent"
  | "purchase_order"
  | "purchase_return"
  | "sales_order"
  | "sales_return";

export type DaybookNotification = {
  amount: number | null;
  at: Date;
  key: string;
  target: NotificationTarget;
  targetId: number;
  title: string;
};

const NOTIFICATION_DAYS = 30;
const NOTIFICATION_LIMIT = 30;

/**
 * What other people did that concerns this business (client 2026-12-21):
 * orders, cancellations, deliveries, payments, returns and estimates. Read
 * from the records themselves, so nothing extra has to be saved. Things this
 * business did are left out.
 */
export async function loadNotifications(
  owner: DaybookOwner,
  now = new Date(),
): Promise<DaybookNotification[]> {
  const since = new Date(now.getTime() - NOTIFICATION_DAYS * 86_400_000);
  const isBuyer = eq(order.userId, owner.ownerId);
  const mine = or(isBuyer, soldBy(owner)) as SQL;
  const orderColumns = {
    orderId: order.id,
    orderNumber: order.orderNumber,
    buyerId: order.userId,
    sellerShopId: order.shopId,
    sellerWarehouseId: order.warehouseId,
    shippingName: order.shippingName,
  };

  const [orders, invoices, payments, returns, estimates, deliveries] =
    await Promise.all([
      db
        .select({
          ...orderColumns,
          cancelKind: order.cancelKind,
          cancelledAt: order.cancelledAt,
          confirmedAt: order.confirmedAt,
          createdAt: order.createdAt,
          total: order.total,
        })
        .from(order)
        .where(
          and(
            mine,
            or(
              gte(order.createdAt, since),
              gte(order.confirmedAt, since),
              gte(order.cancelledAt, since),
            ),
          ),
        )
        .orderBy(desc(order.updatedAt))
        .limit(100),
      db
        .select({
          ...orderColumns,
          cancelKind: invoice.cancelKind,
          createdAt: invoice.createdAt,
          grandTotal: invoice.grandTotal,
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          receivedAt: invoice.receivedAt,
        })
        .from(invoice)
        .innerJoin(order, eq(invoice.orderId, order.id))
        .where(
          and(
            mine,
            or(gte(invoice.createdAt, since), gte(invoice.receivedAt, since)),
          ),
        )
        .orderBy(desc(invoice.updatedAt))
        .limit(100),
      db
        .select({
          ...orderColumns,
          amount: payment.amount,
          completedAt: payment.completedAt,
          createdAt: payment.createdAt,
          entryType: payment.entryType,
          id: payment.id,
          provider: payment.paymentProvider,
          status: payment.status,
        })
        .from(payment)
        .innerJoin(order, eq(payment.orderId, order.id))
        .where(
          and(
            mine,
            inArray(payment.status, ["pending", "completed"]),
            gte(payment.createdAt, since),
          ),
        )
        .orderBy(desc(payment.createdAt))
        .limit(60),
      db
        .select({
          ...orderColumns,
          amount: orderReturn.totalAmount,
          byBuyer: orderReturn.requestedByBuyer,
          collectedAt: orderReturn.collectedAt,
          createdAt: orderReturn.createdAt,
          id: orderReturn.id,
          orderCancelledAt: order.cancelledAt,
          settlement: orderReturn.settlement,
          status: orderReturn.status,
          updatedAt: orderReturn.updatedAt,
        })
        .from(orderReturn)
        .innerJoin(order, eq(orderReturn.orderId, order.id))
        .where(
          and(
            mine,
            ne(orderReturn.status, "draft"),
            gte(orderReturn.updatedAt, since),
          ),
        )
        .orderBy(desc(orderReturn.updatedAt))
        .limit(60),
      db
        .select({
          approvedAt: estimate.approvedAt,
          buyerId: estimate.customerId,
          id: estimate.id,
          number: estimate.estimateNumber,
          rejectedAt: estimate.rejectedAt,
          sellerWarehouseId: estimate.warehouseId,
          sentAt: estimate.sentAt,
          total: estimate.total,
        })
        .from(estimate)
        .where(
          and(
            or(
              eq(estimate.customerId, owner.ownerId),
              eq(estimate.warehouseId, owner.ownerId),
            ),
            gte(estimate.updatedAt, since),
          ),
        )
        .orderBy(desc(estimate.updatedAt))
        .limit(40),
      // This business's own riders at the door.
      db
        .select({
          ...orderColumns,
          at: deliveryGroupInvoice.deliveredAt,
          id: deliveryGroupInvoice.id,
          invoiceNumber: invoice.invoiceNumber,
          status: deliveryGroupInvoice.status,
        })
        .from(deliveryGroupInvoice)
        .innerJoin(invoice, eq(deliveryGroupInvoice.invoiceId, invoice.id))
        .innerJoin(order, eq(invoice.orderId, order.id))
        .where(
          and(
            soldBy(owner),
            inArray(deliveryGroupInvoice.status, ["delivered", "failed"]),
            gte(deliveryGroupInvoice.deliveredAt, since),
          ),
        )
        .orderBy(desc(deliveryGroupInvoice.deliveredAt))
        .limit(40),
    ]);

  // Either side can cancel an accepted order; the purchase log says who did.
  const cancelledIds = orders
    .filter((row) => row.cancelledAt && row.cancelKind === "cancel_order")
    .map((row) => row.orderId);
  const peopleIds = new Set<string>();
  for (const row of [...orders, ...invoices, ...payments, ...returns]) {
    for (const id of [row.buyerId, row.sellerShopId, row.sellerWarehouseId]) {
      if (id) peopleIds.add(id);
    }
  }
  for (const row of estimates) {
    peopleIds.add(row.buyerId);
    if (row.sellerWarehouseId) peopleIds.add(row.sellerWarehouseId);
  }
  const [cancelEvents, people] = await Promise.all([
    cancelledIds.length
      ? db
          .select({
            actorId: purchaseEvent.actorId,
            orderId: purchaseEvent.orderId,
          })
          .from(purchaseEvent)
          .where(
            and(
              eq(purchaseEvent.eventType, "cancelled"),
              inArray(purchaseEvent.orderId, cancelledIds),
            ),
          )
      : [],
    peopleIds.size
      ? db
          .select({
            id: user.id,
            name: user.name,
            shopName: user.shopName,
            warehouseName: user.warehouseName,
          })
          .from(user)
          .where(inArray(user.id, [...peopleIds]))
      : [],
  ]);
  const cancelledBy = new Map(
    cancelEvents.map((row) => [row.orderId, row.actorId]),
  );
  const nameById = new Map(
    people.map((row) => [
      row.id,
      row.shopName || row.warehouseName || row.name,
    ]),
  );
  const buyerName = (row: { buyerId: string; shippingName: string | null }) =>
    nameById.get(row.buyerId) || row.shippingName || "A customer";
  const sellerName = (row: {
    sellerShopId: string | null;
    sellerWarehouseId: string | null;
  }) =>
    nameById.get(row.sellerWarehouseId ?? row.sellerShopId ?? "") || "Bikalpo";

  const list: DaybookNotification[] = [];
  const add = (
    key: string,
    at: Date | null,
    title: string,
    target: NotificationTarget,
    targetId: number,
    amount: string | null = null,
  ) => {
    if (!at || at < since) return;
    list.push({
      amount: amount === null ? null : toNumber(amount),
      at,
      key,
      target,
      targetId,
      title,
    });
  };

  for (const row of orders) {
    const key = `order:${row.orderId}`;
    if (row.buyerId === owner.ownerId) {
      const seller = sellerName(row);
      add(
        `${key}:accepted`,
        row.confirmedAt,
        `${seller} accepted your order ${row.orderNumber}`,
        "purchase_order",
        row.orderId,
        row.total,
      );
      const bySeller =
        row.cancelKind === "rejected" ||
        (row.cancelKind === "cancel_order" &&
          cancelledBy.get(row.orderId) !== owner.ownerId);
      if (bySeller) {
        add(
          `${key}:cancelled`,
          row.cancelledAt,
          `${seller} ${row.cancelKind === "rejected" ? "rejected" : "cancelled"} your order ${row.orderNumber}`,
          "purchase_order",
          row.orderId,
          row.total,
        );
      }
      continue;
    }
    add(
      `${key}:new`,
      row.createdAt,
      `New order ${row.orderNumber} from ${buyerName(row)}`,
      "sales_order",
      row.orderId,
      row.total,
    );
    if (
      row.cancelKind === "cancelled" ||
      (row.cancelKind === "cancel_order" &&
        cancelledBy.get(row.orderId) === row.buyerId)
    ) {
      add(
        `${key}:cancelled`,
        row.cancelledAt,
        `${buyerName(row)} cancelled order ${row.orderNumber}`,
        "sales_order",
        row.orderId,
        row.total,
      );
    }
  }

  for (const row of invoices) {
    if (row.buyerId === owner.ownerId) {
      add(
        `invoice:${row.id}:new`,
        row.createdAt,
        `${sellerName(row)} made invoice ${row.invoiceNumber}`,
        "purchase_order",
        row.orderId,
        row.grandTotal,
      );
    } else {
      add(
        `invoice:${row.id}:received`,
        row.receivedAt,
        `${buyerName(row)} received ${row.invoiceNumber}`,
        "sales_order",
        row.orderId,
        row.grandTotal,
      );
    }
  }

  for (const row of payments) {
    const recordedBySeller = row.provider === SELLER_RECORDED_PROVIDER;
    const at = row.completedAt ?? row.createdAt;
    if (row.buyerId === owner.ownerId) {
      if (row.entryType === "refund") {
        add(
          `payment:${row.id}`,
          at,
          `${sellerName(row)} refunded you for ${row.orderNumber}`,
          "purchase_order",
          row.orderId,
          row.amount,
        );
      } else if (
        recordedBySeller ||
        // The buyer's own payment, once the seller has received it.
        (row.status === "completed" &&
          BUYER_PROVIDERS.includes(row.provider ?? ""))
      ) {
        add(
          `payment:${row.id}`,
          at,
          `${sellerName(row)} recorded your payment for ${row.orderNumber}`,
          "purchase_order",
          row.orderId,
          row.amount,
        );
      }
    } else if (!recordedBySeller && row.entryType !== "refund") {
      add(
        `payment:${row.id}`,
        at,
        row.status === "pending"
          ? `Payment to confirm from ${buyerName(row)} for ${row.orderNumber}`
          : `${buyerName(row)} paid for ${row.orderNumber}`,
        "sales_order",
        row.orderId,
        row.amount,
      );
    }
  }

  for (const row of returns) {
    if (!row.byBuyer) {
      // A cancelled order already says so; its goods came back with it.
      if (row.buyerId === owner.ownerId && !row.orderCancelledAt) {
        add(
          `return:${row.id}`,
          row.createdAt,
          `${sellerName(row)} took back goods of ${row.orderNumber}`,
          "purchase_return",
          row.id,
          row.amount,
        );
      }
      continue;
    }
    if (row.buyerId !== owner.ownerId) {
      add(
        `return:${row.id}`,
        row.createdAt,
        `${buyerName(row)} asked to return goods of ${row.orderNumber}`,
        "sales_return",
        row.id,
        row.amount,
      );
      continue;
    }
    const step = row.settlement
      ? row.settlement === "refund"
        ? "refunded your return"
        : "adjusted your return"
      : {
          approved: "accepted your return",
          collected: "collected your return",
          rejected: "rejected your return",
        }[row.status as string];
    if (step) {
      add(
        `return:${row.id}:${row.settlement ?? row.status}`,
        row.settlement ? row.updatedAt : (row.collectedAt ?? row.updatedAt),
        `${sellerName(row)} ${step} of ${row.orderNumber}`,
        "purchase_return",
        row.id,
        row.amount,
      );
    }
  }

  for (const row of estimates) {
    if (row.buyerId === owner.ownerId) {
      add(
        `estimate:${row.id}:sent`,
        row.sentAt,
        `${sellerName({ ...row, sellerShopId: null })} sent you estimate ${row.number}`,
        "estimate_received",
        row.id,
        row.total,
      );
    } else {
      const buyer = nameById.get(row.buyerId) ?? "A customer";
      add(
        `estimate:${row.id}:answer`,
        row.rejectedAt ?? row.approvedAt,
        `${buyer} ${row.rejectedAt ? "rejected" : "accepted"} estimate ${row.number}`,
        "estimate_sent",
        row.id,
        row.total,
      );
    }
  }

  for (const row of deliveries) {
    add(
      `delivery:${row.id}`,
      row.at,
      row.status === "failed"
        ? `Delivery failed: ${row.invoiceNumber}`
        : `Rider delivered ${row.invoiceNumber}`,
      "sales_order",
      row.orderId,
    );
  }

  return list
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, NOTIFICATION_LIMIT);
}

/** Today's close, or null while the day is open. */
export async function loadDayClose(owner: DaybookOwner, now = new Date()) {
  const [row] = await db
    .select({
      closedAt: dayClose.closedAt,
      closedBy: user.name,
      countedCash: dayClose.countedCash,
      difference: dayClose.difference,
      systemCash: dayClose.systemCash,
    })
    .from(dayClose)
    .leftJoin(user, eq(dayClose.closedById, user.id))
    .where(
      and(
        eq(dayClose.ownerId, owner.ownerId),
        eq(dayClose.ownerType, owner.ownerType),
        eq(dayClose.businessDate, dhakaDateString(now)),
      ),
    )
    .limit(1);
  return row
    ? {
        ...row,
        countedCash: toNumber(row.countedCash),
        difference: toNumber(row.difference),
        systemCash: toNumber(row.systemCash),
      }
    : null;
}

/** Thrown for things the person can fix; the router shows the message. */
export class DayCloseError extends Error {}

/**
 * Closes today: keeps the counted cash and posts the difference to
 * Cash Over & Short, so Cash on Hand matches the drawer.
 */
export async function closeDay(
  owner: DaybookOwner,
  input: { actorId: string; countedCash: number; expectedSystemCash: number },
  now = new Date(),
  client: Pick<typeof db, "transaction"> = db,
) {
  const date = dhakaDateString(now);
  return client.transaction(async (tx) => {
    // Claims the day first, so two people closing at once can't both post.
    const [claimed] = await tx
      .insert(dayClose)
      .values({
        businessDate: date,
        closedAt: now,
        closedById: input.actorId,
        countedCash: input.countedCash.toFixed(2),
        difference: "0.00",
        ownerId: owner.ownerId,
        ownerType: owner.ownerType,
        systemCash: "0.00",
      })
      .onConflictDoNothing()
      .returning({ id: dayClose.id });
    if (!claimed) throw new DayCloseError("Today is already closed");

    await ensurePosPaymentAccount(tx, { ...owner, method: "cash" });
    const { cashOnHand } = await cashAccounts(tx, owner);
    const locked = await tx
      .select()
      .from(financePaymentAccount)
      .where(
        inArray(
          financePaymentAccount.id,
          cashOnHand.map((row) => row.id),
        ),
      )
      .for("update");
    const cash = pickPrimaryPayment(locked);
    if (!cash) throw new DayCloseError("Cash on Hand account was not found");

    const systemCash = sum(locked, (row) => toNumber(row.currentBalance));
    if (systemCash !== round(input.expectedSystemCash)) {
      throw new DayCloseError(
        "Cash on Hand changed while you were counting. Refresh and check again",
      );
    }
    const { amount, difference, direction } = dayCloseDifference(
      input.countedCash,
      systemCash,
    );

    await tx
      .update(dayClose)
      .set({
        difference: difference.toFixed(2),
        systemCash: systemCash.toFixed(2),
      })
      .where(eq(dayClose.id, claimed.id));

    if (amount > 0) {
      const accounts = await resolveOwnerPostingAccounts(tx, {
        accountCodes: [DISCREPANCY_ACCOUNT_CODE],
        ...owner,
      });
      const discrepancy = accounts.get(DISCREPANCY_ACCOUNT_CODE);
      if (!discrepancy) {
        throw new DayCloseError("Cash Over & Short account was not found");
      }
      const cashBefore = toNumber(cash.currentBalance);
      const expenseBefore = toNumber(discrepancy.currentBalance);
      const cashAfter = round(cashBefore + difference);
      const expenseAfter = round(expenseBefore - difference);

      await tx
        .update(financePaymentAccount)
        .set({ currentBalance: cashAfter.toFixed(2), updatedAt: now })
        .where(eq(financePaymentAccount.id, cash.id));
      // The shared cash account holds no one's balance; an own copy does.
      await tx
        .update(financeAccount)
        .set({ currentBalance: cashAfter.toFixed(2), updatedAt: now })
        .where(
          and(
            eq(financeAccount.id, cash.financeAccountId),
            eq(financeAccount.ownerId, owner.ownerId),
          ),
        );
      await tx
        .update(financeAccount)
        .set({ currentBalance: expenseAfter.toFixed(2), updatedAt: now })
        .where(eq(financeAccount.id, discrepancy.id));

      const label = difference < 0 ? "Money Out" : "Money In";
      const line = difference < 0 ? "Cash short" : "Cash extra";
      const start = `${label} | ${label} No: ${dayCloseNumber(date)} | Name: Day close`;
      const entry = {
        amount: amount.toFixed(2),
        createdAt: now,
        direction,
        entryType: "adjustment" as const,
        ownerId: owner.ownerId,
        ownerType: owner.ownerType,
        referenceType: "adjustment" as const,
      };
      await tx.insert(financialLedger).values([
        {
          ...entry,
          balanceAfter: cashAfter.toFixed(2),
          balanceBefore: cashBefore.toFixed(2),
          description: `${start} | Cash/Bank: ${cash.name} | Accounts: ${discrepancy.name} (${line})`,
          referenceId: cash.id,
        },
        {
          ...entry,
          balanceAfter: expenseAfter.toFixed(2),
          balanceBefore: expenseBefore.toFixed(2),
          description: `${start} | Account: ${discrepancy.name} | Description: ${line} | Cash/Bank: ${cash.name}`,
          referenceId: discrepancy.id,
        },
      ]);
    }
    return { countedCash: input.countedCash, difference, systemCash };
  });
}
