import assert from "node:assert/strict";
import test from "node:test";
import {
  openInvoiceBalances,
  splitPaymentsByInvoice,
} from "./payment-invoice-split";

const day = (n: number) => new Date(2026, 11, n);
const invoices = new Map([
  [
    1,
    [
      { id: 6, total: 12_000 },
      { id: 7, total: 11_890 },
      { id: 8, total: 10_160 },
    ],
  ],
]);

test("one payment over three invoices becomes one piece per invoice", () => {
  const pieces = splitPaymentsByInvoice(
    [{ id: 10, orderId: 1, amount: 34_050, date: day(4) }],
    invoices,
  );
  assert.deepEqual(pieces.get(10), [
    { invoiceId: 6, amount: 12_000 },
    { invoiceId: 7, amount: 11_890 },
    { invoiceId: 8, amount: 10_160 },
  ]);
});

test("later payments continue where earlier ones stopped", () => {
  const pieces = splitPaymentsByInvoice(
    [
      { id: 12, orderId: 1, amount: 14_050.5, date: day(9) },
      { id: 11, orderId: 1, amount: 20_000, date: day(4) },
    ],
    invoices,
  );
  assert.deepEqual(pieces.get(11), [
    { invoiceId: 6, amount: 12_000 },
    { invoiceId: 7, amount: 8_000 },
  ]);
  assert.deepEqual(pieces.get(12), [
    { invoiceId: 7, amount: 3_890 },
    { invoiceId: 8, amount: 10_160.5 },
  ]);
});

test("a payment with no invoice yet stays one piece without one", () => {
  const pieces = splitPaymentsByInvoice(
    [{ id: 13, orderId: 2, amount: 500, date: day(4) }],
    invoices,
  );
  assert.deepEqual(pieces.get(13), [{ invoiceId: null, amount: 500 }]);
});

test("recorded allocations are used as they are", () => {
  const pieces = splitPaymentsByInvoice(
    [
      { id: 14, orderId: 1, amount: 10_160, date: day(4) },
      { id: 15, orderId: 1, amount: 12_000, date: day(5) },
    ],
    invoices,
    new Map([[14, [{ invoiceId: 8, amount: 10_160 }]]]),
  );
  assert.deepEqual(pieces.get(14), [{ invoiceId: 8, amount: 10_160 }]);
  assert.deepEqual(pieces.get(15), [{ invoiceId: 6, amount: 12_000 }]);
});

test("open balances: allocations first, then older payments oldest first", () => {
  const open = openInvoiceBalances(
    [
      // Supplier Pay put 5,000 on the newest invoice.
      { id: 16, orderId: 1, amount: 5_000, date: day(5) },
      // An older payment with no allocation fills the oldest first.
      { id: 17, orderId: 1, amount: 20_000, date: day(3) },
    ],
    invoices,
    new Map([[16, [{ invoiceId: 8, amount: 5_000 }]]]),
  );
  assert.equal(open.get(6), 0);
  assert.equal(open.get(7), 3_890);
  assert.equal(open.get(8), 5_160);
});
