/** The months of the Profit & Loss Report, from the entries of Finance. */
import { cashOverShort } from "./daybook-day";
import type { FinancialEntry } from "./financial-overview-figures";

/**
 * One column of the client's drawing (CONSUMER document), line by line. Total
 * Expense holds the cost of the goods too, so Net Profit is Total Sales less
 * Total Expense.
 */
export type ProfitLossMonth = {
  /** "YYYY-MM" */
  month: string;
  /** Goods sold, less the discount given. */
  sales: number;
  /** Delivery charges, services and other income. */
  others: number;
  totalSales: number;
  /** What the sold goods cost, with damaged stock. */
  purchase: number;
  grossProfit: number;
  salesReturn: number;
  otherExpenses: number;
  totalExpense: number;
  netProfit: number;
};

const round = (value: number) => Math.round(value * 100) / 100;

/** Every month the dates touch. */
export function monthsBetween(startDate: string, endDate: string) {
  const months: string[] = [];
  let [year = 0, month = 1] = startDate.split("-").map(Number);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    if (key > endDate.slice(0, 7)) return months;
    months.push(key);
    year += month === 12 ? 1 : 0;
    month = (month % 12) + 1;
  }
}

export function profitLossMonths(
  entries: FinancialEntry[],
  months: string[],
): ProfitLossMonth[] {
  return months.map((month) => {
    let sales = 0;
    let others = 0;
    let purchase = 0;
    let salesReturn = 0;
    let otherExpenses = 0;
    let cashShort = 0;
    for (const entry of entries) {
      if (!entry.day.startsWith(month)) continue;
      if (entry.kind === "goods") purchase += entry.amount;
      else if (entry.kind === "other") otherExpenses += entry.amount;
      else if (entry.kind === "cash_short") cashShort += entry.amount;
      else if (entry.returned) salesReturn -= entry.amount;
      else {
        others += entry.others ?? 0;
        sales += entry.amount - (entry.others ?? 0);
      }
    }
    const cash = cashOverShort(cashShort);
    others += cash.income;
    otherExpenses += cash.expense;
    const totalSales = sales + others;
    const totalExpense = purchase + salesReturn + otherExpenses;
    return {
      month,
      sales: round(sales),
      others: round(others),
      totalSales: round(totalSales),
      purchase: round(purchase),
      grossProfit: round(totalSales - purchase),
      salesReturn: round(salesReturn),
      otherExpenses: round(otherExpenses),
      totalExpense: round(totalExpense),
      netProfit: round(totalSales - totalExpense),
    };
  });
}
