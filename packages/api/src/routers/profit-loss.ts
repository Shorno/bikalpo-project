import { db } from "@bikalpo-project/db";
import {
  expense,
  expenseCategory,
  financeAccount,
  financialLedger,
  warehousePosSale,
} from "@bikalpo-project/db/schema";
import { and, eq, gte, isNotNull, lte, sql } from "drizzle-orm";
import { z } from "zod";

import { shopOrWarehousePermissionProcedure } from "../index";
import { cashOverShort, isCashDifference } from "../services/daybook-day";
import { sellerInvoiceTotals } from "../services/order-sale-accounting";
import {
  addSaleParts,
  DELIVERY_INCOME_CODE,
  posSaleParts,
  SALES_DISCOUNT_CODE,
  type SaleParts,
} from "../services/sale-income";
import { costBetween, stockCosts } from "../services/stock-cost";
import { getRetailerPosJournalRevenue } from "../services/warehouse-pos-accounting";
import { shopOrWarehouseOwnerScope } from "../shop-portal-scope";

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  const parsed = Number.parseFloat(value ?? "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

function toMoney(value: number) {
  return value.toFixed(2);
}

function hasAmount(row: { amount: string }) {
  return Math.abs(toNumber(row.amount)) >= 0.005;
}

function endOfMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function dateValue(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(
    2,
    "0",
  )}`;
}

function percentage(value: number, total: number) {
  if (total === 0) {
    return "0.00";
  }

  return ((value / total) * 100).toFixed(2);
}

function signedProfitLossAmount(input: {
  amount: number;
  direction: "credit" | "debit";
  normalBalance: "credit" | "debit";
}) {
  return input.direction === input.normalBalance ? input.amount : -input.amount;
}

export const profitLossRouter = {
  /** Date range Profit & Loss report */
  getMonthlyPnL: shopOrWarehousePermissionProcedure(
    "shop_profit_loss",
    "view",
    "finance",
  )
    .route({
      method: "POST",
      path: "/profit-loss/monthly",
      tags: ["Profit & Loss"],
      summary: "Profit & Loss",
      description:
        "Profit and loss statement for warehouse and retailer accounts",
    })
    .input(
      z.object({
        year: z.number().int().min(2020).max(2100),
        month: z.number().int().min(1).max(12).optional(),
        startDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        endDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        reportType: z.enum(["accrual", "cash"]).default("accrual"),
      }),
    )
    .handler(async ({ context, input }) => {
      const month = input.month ?? 1;
      const startDate = input.startDate ?? dateValue(input.year, month, 1);
      const endDate =
        input.endDate ??
        dateValue(input.year, month, endOfMonth(input.year, month));
      const startDateTime = new Date(`${startDate}T00:00:00.000+06:00`);
      const endDateTime = new Date(`${endDate}T23:59:59.999+06:00`);
      const { ownerId, ownerType } = shopOrWarehouseOwnerScope(
        context.session.user,
        "finance",
      );
      const isCashBasis = input.reportType === "cash";
      const expenseRows = await db
        .select({
          categoryName: expenseCategory.name,
          categorySlug: expenseCategory.slug,
          total: sql<string>`COALESCE(SUM(${expense.amount}::numeric), 0)::text`,
        })
        .from(expense)
        .innerJoin(expenseCategory, eq(expense.categoryId, expenseCategory.id))
        .where(
          and(
            eq(expense.ownerId, ownerId),
            eq(expense.ownerType, ownerType),
            eq(expense.isVoided, false),
            gte(expense.paymentDate, startDate),
            lte(expense.paymentDate, endDate),
          ),
        )
        .groupBy(expenseCategory.name, expenseCategory.slug);

      const manualProductSaleRows = await db
        .select({
          balanceBefore: financialLedger.balanceBefore,
          direction: financialLedger.direction,
          total: financialLedger.amount,
        })
        .from(financialLedger)
        .where(
          and(
            eq(financialLedger.ownerId, ownerId),
            eq(financialLedger.ownerType, ownerType),
            eq(financialLedger.entryType, "sale"),
            // Wholesaler POS sales are counted from the sale itself below.
            sql`COALESCE(${financialLedger.description}, '') NOT LIKE 'Warehouse POS sale %'`,
            eq(financialLedger.referenceType, "adjustment"),
            gte(financialLedger.createdAt, startDateTime),
            lte(financialLedger.createdAt, endDateTime),
          ),
        );
      const recognizedManualSales = isCashBasis
        ? manualProductSaleRows.filter((row) => row.balanceBefore !== null)
        : manualProductSaleRows;
      const manualProductSales = recognizedManualSales.reduce(
        (sum, row) =>
          row.direction === "credit" ? sum + toNumber(row.total) : sum,
        0,
      );
      const centralProfitLossRows = await db
        .select({
          accountName: financeAccount.name,
          code: financeAccount.code,
          description: financialLedger.description,
          direction: financialLedger.direction,
          line: financeAccount.profitAndLossLine,
          normalBalance: financeAccount.normalBalance,
          total: financialLedger.amount,
        })
        .from(financialLedger)
        .innerJoin(
          financeAccount,
          eq(financialLedger.referenceId, financeAccount.id),
        )
        .where(
          and(
            eq(financialLedger.ownerId, ownerId),
            eq(financialLedger.ownerType, ownerType),
            eq(financialLedger.entryType, "adjustment"),
            eq(financialLedger.referenceType, "adjustment"),
            eq(financeAccount.ownerId, ownerId),
            eq(financeAccount.ownerType, ownerType),
            isNotNull(financeAccount.profitAndLossLine),
            gte(financialLedger.createdAt, startDateTime),
            lte(financialLedger.createdAt, endDateTime),
            sql`(${financialLedger.description} ILIKE 'Money In%' OR ${financialLedger.description} ILIKE 'Money Out%' OR ${financialLedger.description} ILIKE 'Bill due%' OR ${financialLedger.description} ILIKE 'Bill paid%')`,
          ),
        );
      const centralExpenseBreakdown = new Map<string, number>();
      const centralTotals = centralProfitLossRows.reduce(
        (totals, row) => {
          const signedAmount = signedProfitLossAmount({
            amount: toNumber(row.total),
            direction: row.direction,
            normalBalance: row.normalBalance,
          });

          if (isCashDifference(row)) {
            totals.cashShortage += signedAmount;
            totals.cashAccountName = row.accountName;
          } else if (row.code === DELIVERY_INCOME_CODE) {
            totals.deliveryIncome += signedAmount;
          } else if (row.code === SALES_DISCOUNT_CODE) {
            totals.salesDiscount += signedAmount;
          } else if (row.line === "product_sales") {
            totals.productSales += signedAmount;
          } else if (row.line === "service_income") {
            totals.serviceIncome += signedAmount;
          } else if (row.line === "other_income") {
            totals.otherIncome += signedAmount;
          } else if (row.line === "product_purchase_cost") {
            totals.productPurchase += signedAmount;
          } else if (row.line === "operating_expenses") {
            totals.operatingExpenses += signedAmount;
            centralExpenseBreakdown.set(
              row.accountName,
              (centralExpenseBreakdown.get(row.accountName) ?? 0) +
                signedAmount,
            );
          }

          return totals;
        },
        {
          cashAccountName: "Cash Over & Short",
          cashShortage: 0,
          deliveryIncome: 0,
          operatingExpenses: 0,
          otherIncome: 0,
          productPurchase: 0,
          productSales: 0,
          salesDiscount: 0,
          serviceIncome: 0,
        },
      );
      const cashDifference = cashOverShort(centralTotals.cashShortage);
      if (cashDifference.expense > 0) {
        centralExpenseBreakdown.set(
          centralTotals.cashAccountName,
          (centralExpenseBreakdown.get(centralTotals.cashAccountName) ?? 0) +
            cashDifference.expense,
        );
      }

      /** Money received on a cash basis can't be told apart, so it is goods. */
      const received = (goods: number): SaleParts => ({
        delivery: 0,
        discount: 0,
        goods,
        other: 0,
      });
      const sales: SaleParts[] = [];

      if (ownerType === "warehouse") {
        const [invoices, posRevenueRows] = await Promise.all([
          // Delivered invoices, as the Sales page and Finance count them.
          sellerInvoiceTotals({
            ownerId,
            ownerType,
            from: startDateTime,
            to: endDateTime,
          }),
          db
            .select({
              deliveryCharge: warehousePosSale.deliveryCharge,
              discount: warehousePosSale.discount,
              paid: warehousePosSale.paid,
              total: warehousePosSale.total,
            })
            .from(warehousePosSale)
            .where(
              and(
                eq(warehousePosSale.warehouseId, ownerId),
                eq(warehousePosSale.status, "completed"),
                gte(warehousePosSale.createdAt, startDateTime),
                lte(warehousePosSale.createdAt, endDateTime),
              ),
            ),
        ]);

        sales.push(
          isCashBasis ? received(invoices.received) : invoices,
          ...posRevenueRows.map((row) =>
            isCashBasis ? received(toNumber(row.paid)) : posSaleParts(row),
          ),
        );
      } else {
        const invoices = await sellerInvoiceTotals({
          ownerId,
          ownerType,
          from: startDateTime,
          to: endDateTime,
        });
        sales.push(
          isCashBasis ? received(invoices.received) : invoices,
          await getRetailerPosJournalRevenue({ endDate, ownerId, startDate }),
        );
      }

      const serviceIncome = centralTotals.serviceIncome;
      const sold = addSaleParts(sales);
      const productSales =
        sold.goods + manualProductSales + centralTotals.productSales;
      const deliveryIncome = sold.delivery + centralTotals.deliveryIncome;
      const salesDiscount = sold.discount + centralTotals.salesDiscount;
      const otherIncome =
        sold.other + centralTotals.otherIncome + cashDifference.income;
      // The client's order (Finincial impact.pdf, 2026-12-27): what the goods
      // sold for, less what they cost, is the gross profit. A delivery charge
      // is Other Income, never part of the sales.
      const netSales = productSales - salesDiscount;
      const otherIncomeTotal = serviceIncome + deliveryIncome + otherIncome;
      const revenue = netSales + otherIncomeTotal;
      const { costs } = await stockCosts({ ownerId, ownerType });
      const costOf = (kind: "lost" | "sold") =>
        costBetween(
          costs.filter((row) => row.kind === kind),
          startDateTime,
          endDateTime,
        );
      const soldCost = costOf("sold");
      const lostCost = costOf("lost");
      const cogs = soldCost + lostCost + centralTotals.productPurchase;
      const grossProfit = netSales - cogs;
      const totalExpenses =
        expenseRows.reduce((sum, row) => sum + toNumber(row.total), 0) +
        centralTotals.operatingExpenses +
        cashDifference.expense;
      const netProfit = grossProfit + otherIncomeTotal - totalExpenses;
      const incomeBreakdown = [
        {
          category: "Product Sales",
          slug: "product-sales",
          amount: toMoney(productSales),
        },
        {
          // A discount lowers income, so it is a minus here.
          category: "Less: Sales Discount",
          slug: "sales-discount",
          amount: toMoney(-salesDiscount),
        },
      ].filter(hasAmount);
      const otherIncomeBreakdown = [
        {
          category: "Delivery Charge Income",
          slug: "delivery-income",
          amount: toMoney(deliveryIncome),
        },
        {
          category: "Service Income",
          slug: "service-income",
          amount: toMoney(serviceIncome),
        },
        {
          category: "Other Income",
          slug: "other-income",
          amount: toMoney(otherIncome),
        },
      ].filter(hasAmount);
      const costBreakdown = [
        {
          category: "Cost of Goods Sold",
          slug: "cost-of-goods-sold",
          amount: toMoney(soldCost),
        },
        {
          category: "Damaged or Lost Stock",
          slug: "lost-stock",
          amount: toMoney(lostCost),
        },
        {
          // Typed straight on a purchase cost account in the Daybook.
          category: "Other Purchase Cost",
          slug: "other-purchase-cost",
          amount: toMoney(centralTotals.productPurchase),
        },
      ].filter(hasAmount);
      const expenseBreakdown = [
        ...expenseRows.map((row) => ({
          category: row.categoryName,
          slug: row.categorySlug,
          amount: toMoney(toNumber(row.total)),
        })),
        ...Array.from(centralExpenseBreakdown.entries()).map(
          ([category, amount]) => ({
            category,
            slug: category.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
            amount: toMoney(amount),
          }),
        ),
      ].filter(hasAmount);

      return {
        period: {
          year: input.year,
          month,
          startDate,
          endDate,
          reportType: input.reportType,
        },
        revenue: toMoney(revenue),
        income: {
          breakdown: incomeBreakdown,
          total: toMoney(netSales),
        },
        cogs: toMoney(cogs),
        costOfGoods: {
          breakdown: costBreakdown,
          total: toMoney(cogs),
        },
        grossProfit: toMoney(grossProfit),
        grossProfitPercent: percentage(grossProfit, netSales),
        expenses: {
          breakdown: expenseBreakdown,
          total: toMoney(totalExpenses),
        },
        otherIncome: {
          breakdown: otherIncomeBreakdown,
          total: toMoney(otherIncomeTotal),
        },
        netProfit: toMoney(netProfit),
        netProfitPercent: percentage(netProfit, revenue),
      };
    }),
};
