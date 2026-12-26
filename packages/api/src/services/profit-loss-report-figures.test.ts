import assert from "node:assert/strict";
import { test } from "node:test";
import type { FinancialEntry } from "./financial-overview-figures";
import { monthsBetween, profitLossMonths } from "./profit-loss-report-figures";

const entry = (
  day: string,
  kind: FinancialEntry["kind"],
  amount: number,
  more: Partial<FinancialEntry> = {},
): FinancialEntry => ({ day, kind, amount, document: true, ...more });

test("The columns are the months the dates touch, over a new year too", () => {
  assert.deepEqual(monthsBetween("2026-11-20", "2027-01-03"), [
    "2026-11",
    "2026-12",
    "2027-01",
  ]);
  assert.deepEqual(monthsBetween("2027-01-01", "2026-12-31"), []);
});

test("Each month adds up as the client drew it", () => {
  const [june, july] = profitLossMonths(
    [
      entry("2026-07-02", "income", 1060, { others: 60 }),
      entry("2026-07-05", "income", -200, { returned: true }),
      entry("2026-07-05", "goods", 700),
      entry("2026-07-09", "other", 50),
      entry("2026-07-10", "cash_short", 5),
      entry("2026-06-30", "cash_short", -10),
    ],
    ["2026-06", "2026-07"],
  );
  assert.deepEqual(july, {
    month: "2026-07",
    sales: 1000,
    others: 60,
    totalSales: 1060,
    purchase: 700,
    grossProfit: 360,
    salesReturn: 200,
    otherExpenses: 55,
    totalExpense: 955,
    netProfit: 105,
  });
  // Cash over is income.
  assert.equal(june?.others, 10);
  assert.equal(june?.netProfit, 10);
});
