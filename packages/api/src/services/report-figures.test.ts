import { test } from "bun:test";
import assert from "node:assert/strict";
import {
  billStatus,
  billTotals,
  purchaseOrderFigures,
  reportNet,
  reportTotals,
  returnsByInvoice,
  type SalesReportRow,
} from "./report-figures";

test("the totals add up like the client's example", () => {
  const rows = [
    [25_000, 500, 0],
    [18_000, 0, 0],
    [32_000, 1_000, 500],
    [45_000, 0, 0],
  ].map(
    ([amount = 0, discount = 0, returned = 0], id): SalesReportRow => ({
      kind: "invoice",
      id,
      invoiceNumber: `INV-${id}`,
      day: "2026-07-17",
      customerKey: "user:1",
      customer: "Noor Store",
      phone: null,
      amount,
      discount,
      returned,
      net: reportNet({ amount, discount, returned }),
    }),
  );
  assert.deepEqual(
    rows.map((row) => row.net),
    [24_500, 18_000, 30_500, 45_000],
  );
  assert.deepEqual(reportTotals(rows), {
    count: 4,
    amount: 120_000,
    discount: 1_500,
    returned: 500,
    net: 118_000,
  });
});

test("a return goes to its invoice, or over the order's invoices", () => {
  const invoices = [
    { id: 1, orderId: 10, total: 100 },
    { id: 2, orderId: 10, total: 50 },
    { id: 3, orderId: 11, total: 80 },
  ];
  const returned = returnsByInvoice(invoices, [
    { orderId: 10, invoiceId: null, amount: 90 },
    { orderId: 10, invoiceId: 1, amount: 30 },
    { orderId: 11, invoiceId: 3, amount: 5 },
  ]);
  // Invoice 1 has room for 70 more, the other 20 come off invoice 2.
  assert.deepEqual([...returned].sort(), [
    [1, 100],
    [2, 20],
    [3, 5],
  ]);
});

test("a return bigger than the order still counts in full", () => {
  const returned = returnsByInvoice(
    [{ id: 1, orderId: 10, total: 100 }],
    [{ orderId: 10, invoiceId: 99, amount: 130 }],
  );
  assert.equal(returned.get(1), 130);
});

test("an order that came in parts is one purchase", () => {
  const first = new Date("2026-07-17T04:00:00Z");
  const second = new Date("2026-07-18T04:00:00Z");
  assert.deepEqual(
    purchaseOrderFigures([
      { orderId: 1, at: second, total: 24_500, discount: 500, returned: 0 },
      { orderId: 2, at: first, total: 18_000, discount: 0, returned: 0 },
      { orderId: 1, at: first, total: 7_000, discount: 1_000, returned: 500 },
    ]),
    [
      {
        orderId: 1,
        at: second,
        amount: 33_000,
        discount: 1_500,
        returned: 500,
      },
      { orderId: 2, at: first, amount: 18_000, discount: 0, returned: 0 },
    ],
  );
});

test("a bill is overdue only after its due date, and never without one", () => {
  const today = "2026-12-27";
  assert.equal(billStatus({ total: 9, due: 0, dueDay: "2026-12-01" }, today), "paid");
  assert.equal(billStatus({ total: 9, due: 5, dueDay: "2026-12-26" }, today), "overdue");
  assert.equal(billStatus({ total: 9, due: 5, dueDay: "2026-12-27" }, today), "unpaid");
  assert.equal(billStatus({ total: 9, due: 5, dueDay: null }, today), "unpaid");
});

test("the bill totals add up like the client's example", () => {
  assert.deepEqual(
    billTotals([
      { total: 25_000, due: 25_000, status: "unpaid" },
      { total: 18_000, due: 0, status: "paid" },
      { total: 32_000, due: 32_000, status: "unpaid" },
      { total: 45_000, due: 25_000, status: "overdue" },
    ]),
    { count: 4, outstanding: 82_000, paid: 38_000, overdue: 25_000 },
  );
});

test("a part-paid invoice is Partial on the Receivable Report only", () => {
  const today = "2026-12-27";
  const bill = { total: 25_000, due: 15_000, dueDay: "2026-12-30" };
  assert.equal(billStatus(bill, today), "unpaid");
  assert.equal(billStatus(bill, today, { partial: true }), "partial");
  assert.equal(
    billStatus({ ...bill, due: 25_000 }, today, { partial: true }),
    "unpaid",
  );
  assert.equal(
    billStatus({ ...bill, dueDay: "2026-12-20" }, today, { partial: true }),
    "overdue",
  );
});
