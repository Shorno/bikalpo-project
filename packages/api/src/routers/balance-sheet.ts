import { db } from "@bikalpo-project/db";
import {
  expense,
  financeAccount,
  financePaymentAccount,
  financialLedger,
  warehousePosSale,
} from "@bikalpo-project/db/schema";
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNotNull,
  lte,
  ne,
  sql,
} from "drizzle-orm";
import { z } from "zod";

import { shopOrWarehousePermissionProcedure } from "../index";
import { movedSince } from "../services/account-entries";
import { mergeRowsByLabel } from "../services/finance-account-groups";
import { moneyTotals } from "../services/finance-account-tree";
import { sellerInvoiceTotals } from "../services/order-sale-accounting";
import {
  costBetween,
  inventoryAsset,
  stockCosts,
} from "../services/stock-cost";
import { getRetailerPosJournalRevenue } from "../services/warehouse-pos-accounting";
import { shopOrWarehouseOwnerScope } from "../shop-portal-scope";

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toMoney(value: number) {
  return value.toFixed(2);
}

function signedProfitLossAmount(input: {
  amount: number;
  direction: "credit" | "debit";
  normalBalance: "credit" | "debit";
}) {
  return input.direction === input.normalBalance ? input.amount : -input.amount;
}

function getCashAndBankRows(rows: Array<{ amount: number; label: string }>) {
  return rows.length > 0 ? rows : [{ amount: 0, label: "Cash on Hand" }];
}

function formatReportDate(value: string) {
  const [rawYear, rawMonth, rawDay] = value.split("-");
  const year = Number.parseInt(rawYear ?? "", 10);
  const month = Number.parseInt(rawMonth ?? "", 10);
  const day = Number.parseInt(rawDay ?? "", 10);

  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

export const balanceSheetRouter = {
  getBalanceSheet: shopOrWarehousePermissionProcedure(
    "shop_balance_sheet",
    "view",
    "finance",
  )
    .route({
      method: "POST",
      path: "/balance-sheet",
      tags: ["Balance Sheet"],
      summary: "Balance sheet",
      description: "As-of balance sheet for warehouse and retailer accounts",
    })
    .input(
      z.object({
        year: z.number().int().min(2020).max(2100),
        startDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        endDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        asOfDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        reportType: z.enum(["accrual", "cash"]).default("accrual"),
      }),
    )
    .handler(async ({ context, input }) => {
      const { ownerId, ownerType } = shopOrWarehouseOwnerScope(
        context.session.user,
        "finance",
      );
      const startDate = input.startDate ?? `${input.year}-01-01`;
      const endDate = input.endDate ?? input.asOfDate ?? `${input.year}-12-31`;
      const startDateTime = new Date(`${startDate}T00:00:00.000+06:00`);
      const asOfEnd = new Date(`${endDate}T23:59:59.999+06:00`);
      const isCashBasis = input.reportType === "cash";
      // The accounts hold today's balances. What was booked after the chosen
      // day comes off, so an older date shows what was there that day.
      const later = await movedSince({ ownerId, ownerType }, endDate);
      const paymentRows = await db
        .select({
          id: financePaymentAccount.id,
          code: financePaymentAccount.code,
          currentBalance: financePaymentAccount.currentBalance,
          isDefault: financePaymentAccount.isDefault,
          name: financePaymentAccount.name,
          type: financePaymentAccount.type,
        })
        .from(financePaymentAccount)
        .where(
          and(
            eq(financePaymentAccount.ownerId, ownerId),
            eq(financePaymentAccount.ownerType, ownerType),
            eq(financePaymentAccount.isActive, true),
          ),
        )
        .orderBy(
          asc(financePaymentAccount.type),
          asc(financePaymentAccount.name),
        );
      const cashBankRows = paymentRows.map((row) => ({
        ...row,
        currentBalance: toMoney(
          toNumber(row.currentBalance) - (later.byPayment.get(row.id) ?? 0),
        ),
      }));
      // Cash, then one total for the banks and one for mobile banking (client's
      // Finance.pdf part 6). Each bank's own balance is on the Accounts page.
      const currentCashBankRows = mergeRowsByLabel(moneyTotals(cashBankRows));

      const accountRows = await db
        .select({
          id: financeAccount.id,
          amount: financeAccount.currentBalance,
          accountType: financeAccount.accountType,
          balanceSheetLine: financeAccount.balanceSheetLine,
          label: financeAccount.name,
          normalBalance: financeAccount.normalBalance,
        })
        .from(financeAccount)
        .where(
          and(
            eq(financeAccount.ownerId, ownerId),
            eq(financeAccount.ownerType, ownerType),
            // Holds the purchases only. The Inventory Asset is worked out
            // below, less the cost of what was sold.
            ne(financeAccount.code, "1003-inventory"),
            inArray(financeAccount.balanceSheetLine, [
              "fixed_assets",
              "supplier_advance",
              "supplier_refund_receivable",
              "inventory",
              "loan_payable",
              "customer_advance",
              "accounts_payable",
              "accounts_receivable",
              "owner_capital",
              "owner_drawings",
            ]),
          ),
        )
        .orderBy(asc(financeAccount.sortOrder), asc(financeAccount.name));
      const balanceSheetAccountRows = accountRows.map((row) => ({
        ...row,
        amount: toMoney(
          toNumber(row.amount) - (later.byAccount.get(row.id) ?? 0),
        ),
      }));
      const fixedAssetRows = balanceSheetAccountRows.filter(
        (row) =>
          row.accountType === "asset" &&
          row.balanceSheetLine === "fixed_assets",
      );
      const longTermAssetRows = mergeRowsByLabel(
        fixedAssetRows.map((row) => ({
          amount: toNumber(row.amount),
          label: row.label,
        })),
      ).filter((row) => row.amount !== 0);
      const fixedAssets = longTermAssetRows.reduce(
        (sum, row) => sum + row.amount,
        0,
      );

      const supplierAdvanceRows = balanceSheetAccountRows.filter(
        (row) =>
          row.accountType === "asset" &&
          row.balanceSheetLine === "supplier_advance",
      );
      const currentSupplierAdvanceRows = mergeRowsByLabel(
        supplierAdvanceRows.map((row) => ({
          amount: toNumber(row.amount),
          label: row.label,
        })),
      ).filter((row) => row.amount !== 0);
      const supplierAdvance = currentSupplierAdvanceRows.reduce(
        (sum, row) => sum + row.amount,
        0,
      );

      const supplierRefundRows = balanceSheetAccountRows.filter(
        (row) =>
          row.accountType === "asset" &&
          row.balanceSheetLine === "supplier_refund_receivable",
      );
      const currentSupplierRefundRows = supplierRefundRows
        .map((row) => ({
          amount: toNumber(row.amount),
          label: row.label,
        }))
        .filter((row) => row.amount !== 0);
      const supplierRefundReceivable = currentSupplierRefundRows.reduce(
        (sum, row) => sum + row.amount,
        0,
      );

      const inventoryRows = balanceSheetAccountRows.filter(
        (row) =>
          row.accountType === "asset" && row.balanceSheetLine === "inventory",
      );
      const stock = await stockCosts({ ownerId, ownerType });
      const currentInventoryRows = mergeRowsByLabel([
        { amount: inventoryAsset(stock, asOfEnd), label: "Inventory Asset" },
        ...inventoryRows.map((row) => ({
          amount: toNumber(row.amount),
          label: row.label,
        })),
      ]).filter((row) => row.amount !== 0);
      const inventory = currentInventoryRows.reduce(
        (sum, row) => sum + row.amount,
        0,
      );

      const loanPayableRows = balanceSheetAccountRows.filter(
        (row) =>
          row.accountType === "liability" &&
          row.balanceSheetLine === "loan_payable",
      );
      const currentLoanRows = mergeRowsByLabel(
        loanPayableRows.map((row) => ({
          amount: toNumber(row.amount),
          label: row.label,
        })),
      ).filter((row) => row.amount !== 0);
      const loanPayable = currentLoanRows.reduce(
        (sum, row) => sum + row.amount,
        0,
      );

      const customerAdvanceRows = balanceSheetAccountRows.filter(
        (row) =>
          row.accountType === "liability" &&
          row.balanceSheetLine === "customer_advance",
      );
      const currentCustomerAdvanceRows = mergeRowsByLabel(
        customerAdvanceRows.map((row) => ({
          amount: toNumber(row.amount),
          label: row.label,
        })),
      ).filter((row) => row.amount !== 0);
      const customerAdvance = currentCustomerAdvanceRows.reduce(
        (sum, row) => sum + row.amount,
        0,
      );

      const accountsPayableRows = balanceSheetAccountRows.filter(
        (row) =>
          row.accountType === "liability" &&
          row.balanceSheetLine === "accounts_payable",
      );
      const currentAccountsPayableRows = accountsPayableRows
        .map((row) => ({
          amount: toNumber(row.amount),
          label: row.label,
        }))
        .filter((row) => row.amount !== 0);
      const manualAccountsPayable = isCashBasis
        ? 0
        : currentAccountsPayableRows.reduce((sum, row) => sum + row.amount, 0);

      const accountsReceivableRows = balanceSheetAccountRows.filter(
        (row) =>
          row.accountType === "asset" &&
          row.balanceSheetLine === "accounts_receivable",
      );
      const manualAccountsReceivable = isCashBasis
        ? 0
        : accountsReceivableRows.reduce(
            (sum, row) => sum + toNumber(row.amount),
            0,
          );

      const equityRows = balanceSheetAccountRows.filter(
        (row) =>
          row.accountType === "equity" &&
          (row.balanceSheetLine === "owner_capital" ||
            row.balanceSheetLine === "owner_drawings"),
      );
      const currentEquityRows = equityRows
        .map((row) => {
          const amount = toNumber(row.amount);
          const signedAmount =
            row.balanceSheetLine === "owner_drawings" ||
            row.normalBalance === "debit"
              ? -Math.abs(amount)
              : amount;

          return {
            amount: signedAmount,
            label: row.label,
          };
        })
        .filter((row) => Math.abs(row.amount) >= 0.005);
      const currentEquity = currentEquityRows.reduce(
        (sum, row) => sum + row.amount,
        0,
      );

      const expenseRows = await db
        .select({ total: expense.amount })
        .from(expense)
        .where(
          and(
            eq(expense.ownerId, ownerId),
            eq(expense.ownerType, ownerType),
            eq(expense.isVoided, false),
            gte(expense.paymentDate, startDate),
            lte(expense.paymentDate, endDate),
          ),
        );

      const expenses = expenseRows.reduce(
        (sum, row) => sum + toNumber(row.total),
        0,
      );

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
            lte(financialLedger.createdAt, asOfEnd),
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
            lte(financialLedger.createdAt, asOfEnd),
            sql`(${financialLedger.description} ILIKE 'Money In%' OR ${financialLedger.description} ILIKE 'Money Out%' OR ${financialLedger.description} ILIKE 'Bill due%' OR ${financialLedger.description} ILIKE 'Bill paid%')`,
          ),
        );
      const centralProfitLoss = centralProfitLossRows.reduce(
        (totals, row) => {
          const signedAmount = signedProfitLossAmount({
            amount: toNumber(row.total),
            direction: row.direction,
            normalBalance: row.normalBalance,
          });

          if (
            row.line === "product_sales" ||
            row.line === "service_income" ||
            row.line === "other_income"
          ) {
            // Sales Discount is a debit account: it lowers income.
            totals.revenue +=
              row.normalBalance === "debit" ? -signedAmount : signedAmount;
          } else if (
            row.line === "product_purchase_cost" ||
            row.line === "operating_expenses"
          ) {
            totals.expense += signedAmount;
          }

          return totals;
        },
        { expense: 0, revenue: 0 },
      );

      let revenue = 0;
      let expenseTotal = expenses;
      let receivable = 0;
      let payable = 0;

      if (ownerType === "warehouse") {
        const [invoices, posRows] = await Promise.all([
          // Delivered invoices, as the Sales page and Finance count them.
          sellerInvoiceTotals({
            ownerId,
            ownerType,
            from: startDateTime,
            to: asOfEnd,
          }),
          db
            .select({
              due: warehousePosSale.due,
              paid: warehousePosSale.paid,
              total: warehousePosSale.total,
            })
            .from(warehousePosSale)
            .where(
              and(
                eq(warehousePosSale.warehouseId, ownerId),
                eq(warehousePosSale.status, "completed"),
                gte(warehousePosSale.createdAt, startDateTime),
                lte(warehousePosSale.createdAt, asOfEnd),
              ),
            ),
        ]);

        const posRevenue = posRows.reduce(
          (sum, row) => sum + toNumber(isCashBasis ? row.paid : row.total),
          0,
        );
        const posDue = posRows.reduce(
          (sum, row) => sum + Math.max(0, toNumber(row.due)),
          0,
        );

        revenue =
          (isCashBasis ? invoices.received : invoices.sales) + posRevenue;
        // Customer Receivable, added below, holds the booked sales.
        receivable = isCashBasis
          ? 0
          : invoices.unbookedDue + posDue - invoices.posReceivable;
      } else {
        const invoices = await sellerInvoiceTotals({
          ownerId,
          ownerType,
          from: startDateTime,
          to: asOfEnd,
        });
        revenue = isCashBasis ? invoices.received : invoices.sales;
        revenue += (
          await getRetailerPosJournalRevenue({ endDate, ownerId, startDate })
        ).total;

        // Customer Receivable, added below, holds the booked sales.
        receivable = isCashBasis ? 0 : invoices.unbookedDue;
      }

      payable += manualAccountsPayable;
      receivable += manualAccountsReceivable;
      revenue += manualProductSales + centralProfitLoss.revenue;
      expenseTotal +=
        costBetween(stock.costs, startDateTime, asOfEnd) +
        centralProfitLoss.expense;

      const retainedEarnings = revenue - expenseTotal;
      const displayedCashBankRows = getCashAndBankRows(currentCashBankRows);
      const cashAndBank = displayedCashBankRows.reduce(
        (sum, row) => sum + row.amount,
        0,
      );
      const totalAssets =
        cashAndBank +
        receivable +
        supplierAdvance +
        supplierRefundReceivable +
        inventory +
        fixedAssets;
      const totalLiabilities = payable + customerAdvance + loanPayable;
      const netAssets = totalAssets - totalLiabilities;
      const openingBalanceEquity = netAssets - currentEquity - retainedEarnings;
      const ownerEquityRows =
        Math.abs(openingBalanceEquity) >= 0.005
          ? [
              ...currentEquityRows,
              {
                label: "Opening Balance Equity",
                amount: openingBalanceEquity,
              },
            ]
          : currentEquityRows;
      const ownerCapital = ownerEquityRows.reduce(
        (sum, row) => sum + row.amount,
        0,
      );
      const totalEquity = ownerCapital + retainedEarnings;
      const asOfLabel = formatReportDate(endDate);
      const startLabel = formatReportDate(startDate);

      return {
        period: {
          asOfDate: endDate,
          asOfLabel,
          endDate,
          reportType: input.reportType,
          startDate,
          year: input.year,
          yearLabel: startLabel,
          yearStart: startDate,
        },
        summary: {
          cashAndBank: toMoney(cashAndBank),
          inventory: toMoney(inventory),
          receivable: toMoney(receivable),
          supplierAdvance: toMoney(supplierAdvance),
          supplierRefundReceivable: toMoney(supplierRefundReceivable),
          customerAdvance: toMoney(customerAdvance),
          payable: toMoney(payable),
          netAssets: toMoney(netAssets),
          retainedEarnings: toMoney(retainedEarnings),
          totalAssets: toMoney(totalAssets),
          totalLiabilities: toMoney(totalLiabilities),
          totalEquity: toMoney(totalEquity),
        },
        sections: [
          {
            title: "Assets",
            groups: [
              {
                title: "Cash and Bank",
                rows: displayedCashBankRows.map((row) => ({
                  label: row.label,
                  amount: toMoney(row.amount),
                  muted: row.amount === 0,
                })),
                total: toMoney(cashAndBank),
                totalLabel: "Total Cash and Bank",
              },
              {
                title: "Inventory",
                rows:
                  currentInventoryRows.length > 0
                    ? currentInventoryRows.map((row) => ({
                        label: row.label,
                        amount: toMoney(row.amount),
                      }))
                    : [
                        {
                          label: "Inventory",
                          amount: toMoney(0),
                          muted: true,
                        },
                      ],
                total: toMoney(inventory),
                totalLabel: "Total Inventory",
              },
              {
                title: "Supplier Advance",
                rows:
                  currentSupplierAdvanceRows.length > 0
                    ? currentSupplierAdvanceRows.map((row) => ({
                        label: row.label,
                        amount: toMoney(row.amount),
                      }))
                    : [
                        {
                          label: "Supplier Advance",
                          amount: toMoney(0),
                          muted: true,
                        },
                      ],
                total: toMoney(supplierAdvance),
                totalLabel: "Total Supplier Advance",
              },
              {
                title: "Other Current Assets",
                rows: [
                  {
                    label: "Accounts Receivable",
                    amount: toMoney(receivable),
                  },
                  ...currentSupplierRefundRows.map((row) => ({
                    label: row.label,
                    amount: toMoney(row.amount),
                  })),
                ],
                total: toMoney(receivable + supplierRefundReceivable),
                totalLabel: "Total Other Current Assets",
              },
              {
                title: "Long-term Assets",
                rows:
                  longTermAssetRows.length > 0
                    ? longTermAssetRows.map((row) => ({
                        label: row.label,
                        amount: toMoney(row.amount),
                      }))
                    : [
                        {
                          label: "Other Long-term Assets",
                          amount: toMoney(0),
                          muted: true,
                        },
                      ],
                total: toMoney(fixedAssets),
                totalLabel: "Total Long-term Assets",
              },
            ],
            total: toMoney(totalAssets),
            totalLabel: "Total Assets",
          },
          {
            title: "Liabilities",
            groups: [
              {
                title: "Current Liabilities",
                rows: [
                  { label: "Accounts Payable", amount: toMoney(payable) },
                  ...currentCustomerAdvanceRows.map((row) => ({
                    label: row.label,
                    amount: toMoney(row.amount),
                  })),
                  ...currentLoanRows.map((row) => ({
                    label: row.label,
                    amount: toMoney(row.amount),
                  })),
                ],
                total: toMoney(payable + customerAdvance + loanPayable),
                totalLabel: "Total Current Liabilities",
              },
              {
                title: "Long-term Liabilities",
                rows: [
                  {
                    label: "Bank Loan",
                    amount: toMoney(0),
                    muted: true,
                  },
                ],
                total: toMoney(0),
                totalLabel: "Total Long-term Liabilities",
              },
            ],
            total: toMoney(totalLiabilities),
            totalLabel: "Total Liabilities",
          },
          {
            title: "Equity",
            groups: [
              {
                title: "Owner Equity",
                rows: ownerEquityRows.map((row) => ({
                  label: row.label,
                  amount: toMoney(row.amount),
                })),
                total: toMoney(ownerCapital),
                totalLabel: "Total Owner Equity",
              },
              {
                title: "Retained Earnings",
                rows: [
                  {
                    label: `Profit between ${startLabel} and ${asOfLabel}`,
                    amount: toMoney(retainedEarnings),
                  },
                ],
                total: toMoney(retainedEarnings),
                totalLabel: "Total Retained Earnings",
              },
            ],
            total: toMoney(totalEquity),
            totalLabel: "Total Equity",
          },
        ],
      };
    }),
};
