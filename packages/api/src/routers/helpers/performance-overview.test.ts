import assert from "node:assert/strict";
import test from "node:test";
import { overviewFigures, overviewPeriods } from "./performance-overview";

const now = new Date(2026, 11, 23, 10);
const rows = [
  // This month: a paid counter sale and an order still on its way.
  { createdAt: new Date(2026, 11, 1), total: 500, due: 0, delivered: true },
  { createdAt: new Date(2026, 11, 20), total: 900, due: 300, delivered: false },
  // Last month.
  { createdAt: new Date(2026, 10, 30), total: 700, due: 200, delivered: true },
];

test("the month counts its own rows and compares the due with last month", () => {
  const figures = overviewFigures(rows, overviewPeriods("month", now));
  assert.equal(figures.value, 1400);
  assert.equal(figures.count, 2);
  assert.equal(figures.due, 300);
  assert.equal(figures.dueChangePercent, 50);
  assert.equal(figures.trend.length, 23);
  assert.deepEqual(figures.trend[19], {
    date: "Dec-20",
    value: 900,
    pending: 900,
    pendingOrders: 1,
  });
});

test("the year is the last 12 months, with nothing to compare", () => {
  const figures = overviewFigures(rows, overviewPeriods("year", now));
  assert.equal(figures.value, 2100);
  assert.equal(figures.count, 3);
  assert.equal(figures.dueChangePercent, null);
  assert.deepEqual(
    figures.trend.slice(-2).map((point) => [point.date, point.value]),
    [
      ["Nov '26", 700],
      ["Dec '26", 1400],
    ],
  );
});
