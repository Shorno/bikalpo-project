import { db } from "@bikalpo-project/db";
import {
  expense,
  financeAccount,
  financialLedger,
  invoice,
  journalEntry,
  journalLine,
  order,
  orderReturn,
  warehousePosSale,
} from "@bikalpo-project/db/schema";
import {
  and,
  eq,
  gte,
  inArray,
  isNotNull,
  like,
  lte,
  type SQL,
  sql,
} from "drizzle-orm";
import { dhakaDateString } from "../utils/date";
import { isCashDifference } from "./daybook-day";
import {
  type FinancialEntry,
  type FinancialOverviewInput,
  financialOverviewFigures,
  financialOverviewRange,
} from "./financial-overview-figures";
import {
  DELIVERY_INCOME_CODE,
  invoiceSaleParts,
  OTHER_INCOME_CODE,
  posSaleParts,
  SALES_DISCOUNT_CODE,
  type SaleParts,
} from "./sale-income";
import { stockCosts } from "./stock-cost";
import { RETAILER_POS_JOURNAL_PREFIX } from "./warehouse-pos-accounting";

type Owner = { ownerId: string; ownerType: "shop" | "warehouse" };
type Instants = { from: Date; to: Date };
export type EntryRange = Instants & { startDate: string; endDate: string };

/**
 * Finance > Financial Overview (client's CONSUMER document, 2026-12-24).
 *
 * Income is counted like Profit & Loss: delivered invoices less returns, POS
 * sales and money entered by hand. Bought stock is not an expense: its cost
 * counts when it is sold (client's Finincial impact.pdf, 2026-12-27).
 */
export async function financialOverview(
  owner: Owner,
  input: FinancialOverviewInput,
  now = new Date(),
) {
  const range = financialOverviewRange(input, dhakaDateString(now));
  const { startDate, endDate } = range.graph;
  const entries = await financialEntries(owner, {
    startDate,
    endDate,
    from: new Date(`${startDate}T00:00:00.000+06:00`),
    to: new Date(`${endDate}T23:59:59.999+06:00`),
  });
  return financialOverviewFigures(entries, range);
}

/** Everything earned and spent in the dates, also for the Profit & Loss Report. */
export async function financialEntries(owner: Owner, range: EntryRange) {
  const sold =
    owner.ownerType === "shop"
      ? and(eq(order.shopId, owner.ownerId), eq(order.orderType, "b2c"))
      : and(eq(order.warehouseId, owner.ownerId), eq(order.orderType, "b2b"));
  const lists = await Promise.all([
    deliveredInvoices(sold, range),
    costOfGoods(owner, range),
    owner.ownerType === "shop"
      ? retailerPosSales(owner, range)
      : wholesalerPosSales(owner, range),
    recordedExpenses(owner, range),
    daybookSales(owner, range),
    daybookAccounts(owner, range),
  ]);
  return lists.flat();
}

/** What the sold goods cost, on the day they were sold. */
async function costOfGoods(
  owner: Owner,
  range: Instants,
): Promise<FinancialEntry[]> {
  const { costs } = await stockCosts(owner);
  return costs
    .filter((row) => row.at >= range.from && row.at <= range.to)
    .map((row) => ({
      day: dhakaDateString(row.at),
      kind: "goods",
      amount: row.amount,
      document: false,
    }));
}

const othersOf = (parts: SaleParts) => parts.delivery + parts.other;

/** Delivered order invoices, less the returns settled in the same dates. */
async function deliveredInvoices(
  orders: SQL | undefined,
  range: Instants,
): Promise<FinancialEntry[]> {
  const deliveredAt = sql`COALESCE(${invoice.deliveredAt}, ${invoice.createdAt})`;
  const [invoices, returns] = await Promise.all([
    db
      .select({
        grandTotal: invoice.grandTotal,
        discountAmount: invoice.discountAmount,
        deliveryCharge: invoice.deliveryCharge,
        shippingCharge: invoice.shippingCharge,
        otherCharge: invoice.otherCharge,
        deliveredAt: invoice.deliveredAt,
        createdAt: invoice.createdAt,
      })
      .from(invoice)
      .innerJoin(order, eq(invoice.orderId, order.id))
      .where(
        and(
          orders,
          eq(invoice.deliveryStatus, "delivered"),
          sql`${deliveredAt} >= ${range.from.toISOString()}::timestamp`,
          sql`${deliveredAt} <= ${range.to.toISOString()}::timestamp`,
        ),
      ),
    db
      .select({
        amount: orderReturn.settlementAmount,
        collectedAt: orderReturn.collectedAt,
      })
      .from(orderReturn)
      .innerJoin(order, eq(orderReturn.orderId, order.id))
      .where(
        and(
          orders,
          isNotNull(orderReturn.settlement),
          gte(orderReturn.collectedAt, range.from),
          lte(orderReturn.collectedAt, range.to),
        ),
      ),
  ]);
  return [
    ...invoices.map((row) => ({
      day: dhakaDateString(row.deliveredAt ?? row.createdAt),
      kind: "income" as const,
      amount: Number(row.grandTotal) || 0,
      document: true,
      others: othersOf(invoiceSaleParts(row)),
    })),
    ...returns.map((row) => ({
      day: dhakaDateString(row.collectedAt ?? undefined),
      kind: "income" as const,
      amount: -(Number(row.amount) || 0),
      document: false,
      returned: true,
    })),
  ];
}

/** One journal per retailer POS sale, as Profit & Loss reads it. */
async function retailerPosSales(
  owner: Owner,
  range: EntryRange,
): Promise<FinancialEntry[]> {
  const rows = await db
    .select({
      day: journalEntry.transactionDate,
      amount: sql<string>`SUM(${journalLine.credit} - ${journalLine.debit})`,
      others: sql<string>`COALESCE(SUM(${journalLine.credit} - ${journalLine.debit}) FILTER (WHERE ${inArray(journalLine.accountCode, [DELIVERY_INCOME_CODE, OTHER_INCOME_CODE])}), 0)`,
    })
    .from(journalLine)
    .innerJoin(journalEntry, eq(journalLine.journalEntryId, journalEntry.id))
    .where(
      and(
        eq(journalEntry.ownerId, owner.ownerId),
        eq(journalEntry.ownerType, "shop"),
        eq(journalEntry.status, "posted"),
        like(journalEntry.journalNumber, `${RETAILER_POS_JOURNAL_PREFIX}%`),
        eq(journalLine.accountType, "income"),
        gte(journalEntry.transactionDate, range.startDate),
        lte(journalEntry.transactionDate, range.endDate),
      ),
    )
    .groupBy(journalEntry.id, journalEntry.transactionDate);
  return rows.map((row) => ({
    day: row.day,
    kind: "income",
    amount: Number(row.amount) || 0,
    document: true,
    others: Number(row.others) || 0,
  }));
}

async function wholesalerPosSales(
  owner: Owner,
  range: EntryRange,
): Promise<FinancialEntry[]> {
  const rows = await db
    .select({
      total: warehousePosSale.total,
      discount: warehousePosSale.discount,
      deliveryCharge: warehousePosSale.deliveryCharge,
      createdAt: warehousePosSale.createdAt,
    })
    .from(warehousePosSale)
    .where(
      and(
        eq(warehousePosSale.warehouseId, owner.ownerId),
        eq(warehousePosSale.status, "completed"),
        gte(warehousePosSale.createdAt, range.from),
        lte(warehousePosSale.createdAt, range.to),
      ),
    );
  return rows.map((row) => ({
    day: dhakaDateString(row.createdAt),
    kind: "income",
    amount: Number(row.total) || 0,
    document: true,
    others: othersOf(posSaleParts(row)),
  }));
}

/** Finance > Expenses. */
async function recordedExpenses(
  owner: Owner,
  range: EntryRange,
): Promise<FinancialEntry[]> {
  const rows = await db
    .select({ amount: expense.amount, day: expense.paymentDate })
    .from(expense)
    .where(
      and(
        eq(expense.ownerId, owner.ownerId),
        eq(expense.ownerType, owner.ownerType),
        eq(expense.isVoided, false),
        gte(expense.paymentDate, range.startDate),
        lte(expense.paymentDate, range.endDate),
      ),
    );
  return rows.map((row) => ({
    day: row.day,
    kind: "other",
    amount: Number(row.amount) || 0,
    document: true,
  }));
}

/**
 * Product sales typed into the Daybook. The cost typed with them is in
 * costOfGoods.
 */
async function daybookSales(
  owner: Owner,
  range: EntryRange,
): Promise<FinancialEntry[]> {
  const rows = await db
    .select({
      amount: financialLedger.amount,
      createdAt: financialLedger.createdAt,
    })
    .from(financialLedger)
    .where(
      and(
        eq(financialLedger.ownerId, owner.ownerId),
        eq(financialLedger.ownerType, owner.ownerType),
        eq(financialLedger.entryType, "sale"),
        eq(financialLedger.direction, "credit"),
        eq(financialLedger.referenceType, "adjustment"),
        // Wholesaler POS sales are read from the sale itself.
        sql`COALESCE(${financialLedger.description}, '') NOT LIKE 'Warehouse POS sale %'`,
        gte(financialLedger.createdAt, range.from),
        lte(financialLedger.createdAt, range.to),
      ),
    );
  return rows.map((row) => ({
    day: dhakaDateString(row.createdAt),
    kind: "income",
    amount: Number(row.amount) || 0,
    document: true,
  }));
}

/** Money In, Money Out and bills typed into the Daybook, by their account. */
async function daybookAccounts(
  owner: Owner,
  range: EntryRange,
): Promise<FinancialEntry[]> {
  const rows = await db
    .select({
      id: financialLedger.id,
      amount: financialLedger.amount,
      createdAt: financialLedger.createdAt,
      description: financialLedger.description,
      direction: financialLedger.direction,
      code: financeAccount.code,
      line: financeAccount.profitAndLossLine,
      normalBalance: financeAccount.normalBalance,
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
        inArray(financeAccount.profitAndLossLine, [
          "product_sales",
          "service_income",
          "other_income",
          "product_purchase_cost",
          "operating_expenses",
        ]),
        gte(financialLedger.createdAt, range.from),
        lte(financialLedger.createdAt, range.to),
        sql`(${financialLedger.description} ILIKE 'Money In%' OR ${financialLedger.description} ILIKE 'Money Out%' OR ${financialLedger.description} ILIKE 'Bill due%' OR ${financialLedger.description} ILIKE 'Bill paid%')`,
      ),
    );
  const seen = new Set<string>();
  return rows.map((row) => {
    // A bill with several lines is still one bill.
    const number = row.description?.match(
      /\| (?:Money (?:In|Out) No|Bill): ([^|]+)/i,
    )?.[1];
    const day = dhakaDateString(row.createdAt);
    const key = number ? `${day}:${number.trim()}` : `row:${row.id}`;
    const document = !seen.has(key);
    seen.add(key);
    const amount = Number(row.amount) || 0;
    const signed = row.direction === row.normalBalance ? amount : -amount;
    // A closed day is not a bill.
    if (isCashDifference(row)) {
      return { day, kind: "cash_short", amount: signed, document: false };
    }
    return {
      day,
      kind:
        row.line === "product_purchase_cost"
          ? "goods"
          : row.line === "operating_expenses"
            ? "other"
            : "income",
      // Sales Discount lowers income.
      amount: row.code === SALES_DISCOUNT_CODE ? -signed : signed,
      document,
      others:
        row.code === DELIVERY_INCOME_CODE ||
        row.line === "service_income" ||
        row.line === "other_income"
          ? signed
          : 0,
    };
  });
}
