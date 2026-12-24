import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type FinancialEntry,
  financialOverviewFigures,
  financialOverviewRange,
} from "./financial-overview-figures";

const today = "2026-07-18";
const entry = (
  day: string,
  kind: FinancialEntry["kind"],
  amount: number,
  document = true,
): FinancialEntry => ({ day, kind, amount, document });

const entries = [
  entry("2026-07-18", "income", 1000),
  entry("2026-07-18", "income", -100, false),
  entry("2026-07-18", "purchase", 400),
  entry("2026-07-02", "other", 50),
  entry("2026-03-31", "income", 500),
  entry("2026-02-28", "purchase", 700),
];

const figures = (
  input: Parameters<typeof financialOverviewRange>[0],
  rows = entries,
) => financialOverviewFigures(rows, financialOverviewRange(input, today));

test("Today counts one day, its graph runs January to December", () => {
  const result = figures({ period: "today" });
  assert.deepEqual(result.income, { total: 900, invoices: 1 });
  assert.deepEqual(result.expense, {
    total: 400,
    purchases: 400,
    other: 0,
    bills: 1,
  });
  assert.deepEqual(result.net, { total: 500, percent: 55.56 });
  assert.equal(result.trend.length, 12);
  assert.deepEqual(result.trend[6], {
    date: "Jul",
    income: 900,
    expense: 450,
    profit: 450,
  });
  assert.equal(result.trend[1]?.profit, -700);
  // Months still to come have no point.
  assert.equal(result.trend[7]?.income, null);
});

test("every filter covers the right days and its graph adds up", () => {
  const expected = [
    ["last_7_days", "2026-07-12", "2026-07-18", 7],
    ["last_30_days", "2026-06-19", "2026-07-18", 30],
    ["this_month", "2026-07-01", "2026-07-31", 31],
    ["last_month", "2026-06-01", "2026-06-30", 30],
    ["last_6_months", "2026-02-01", "2026-07-18", 6],
    ["last_12_months", "2025-08-01", "2026-07-18", 12],
    ["this_year", "2026-01-01", "2026-12-31", 12],
  ] as const;
  for (const [period, startDate, endDate, points] of expected) {
    const result = figures({ period });
    assert.equal(result.startDate, startDate, period);
    assert.equal(result.endDate, endDate, period);
    assert.equal(result.trend.length, points, period);
    assert.equal(
      result.trend.reduce((sum, point) => sum + (point.profit ?? 0), 0),
      result.net.total,
      period,
    );
  }
  assert.equal(figures({ period: "this_year" }).income.total, 1400);
  assert.equal(figures({ period: "last_12_months" }).trend[0]?.date, "Aug '25");
});

test("cash over and short is added up: income when over, expense when short", () => {
  // The client's own example: 500 short, then 1,000 over the next day.
  const short = entry("2026-07-17", "cash_short", 500, false);
  const over = entry("2026-07-18", "cash_short", -1000, false);
  const first = figures({ period: "custom", startDate: "2026-07-17" }, [short]);
  assert.equal(first.income.total, 0);
  assert.deepEqual(first.expense, {
    total: 500,
    purchases: 0,
    other: 500,
    bills: 0,
  });
  const both = figures({ period: "this_month" }, [short, over]);
  assert.deepEqual(both.income, { total: 500, invoices: 0 });
  assert.equal(both.expense.total, 0);
  assert.equal(both.net.total, 500);
});

test("month ends and year changes are handled", () => {
  const range = (period: "last_month" | "last_6_months", day: string) =>
    financialOverviewRange({ period }, day).totals;
  assert.deepEqual(range("last_month", "2028-03-31"), {
    startDate: "2028-02-01",
    endDate: "2028-02-29",
  });
  assert.deepEqual(range("last_month", "2027-01-05"), {
    startDate: "2026-12-01",
    endDate: "2026-12-31",
  });
  assert.equal(range("last_6_months", "2027-01-31").startDate, "2026-08-01");
});

test("a custom range goes by day, then by month when it is long", () => {
  const short = figures({
    period: "custom",
    startDate: "2026-07-02",
    endDate: "2026-07-20",
  });
  assert.equal(short.trend.length, 19);
  assert.equal(short.trend[0]?.expense, 50);
  // Days still to come have no point.
  assert.equal(short.trend[17]?.income, null);

  // Starts and ends inside a month: only the chosen days count.
  const long = figures({
    period: "custom",
    startDate: "2026-02-28",
    endDate: "2026-07-17",
  });
  assert.equal(long.trend.length, 6);
  assert.equal(long.income.total, 500);
  assert.equal(long.expense.total, 750);
  assert.equal(
    long.trend.reduce((sum, point) => sum + (point.profit ?? 0), 0),
    long.net.total,
  );

  // Dates chosen the wrong way round still work.
  const swapped = figures({
    period: "custom",
    startDate: "2026-07-20",
    endDate: "2026-07-02",
  });
  assert.equal(swapped.startDate, "2026-07-02");
});

test("a period with nothing in it is zero, without a percentage", () => {
  const result = figures({ period: "today" }, []);
  assert.deepEqual(result.net, { total: 0, percent: null });
  assert.deepEqual(result.income, { total: 0, invoices: 0 });
});
