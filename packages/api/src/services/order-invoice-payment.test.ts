import assert from "node:assert/strict";
import test from "node:test";
import { allocateOrderPayment } from "./order-invoice-payment";

test("a payment of the whole order clears every invoice, oldest first", () => {
  assert.deepEqual(
    allocateOrderPayment(
      [
        { id: 1, paid: 0, due: 19500 },
        { id: 2, paid: 0, due: 8150 },
        { id: 3, paid: 0, due: 6400 },
      ],
      34050,
    ),
    [
      { id: 1, paid: 19500, due: 0 },
      { id: 2, paid: 8150, due: 0 },
      { id: 3, paid: 6400, due: 0 },
    ],
  );
});

test("a part payment adds to what was paid and stops when it runs out", () => {
  assert.deepEqual(
    allocateOrderPayment(
      [
        { id: 1, paid: 100, due: 900.5 },
        { id: 2, paid: 0, due: 500 },
        { id: 3, paid: 0, due: 500 },
      ],
      1000.75,
    ),
    [
      { id: 1, paid: 1000.5, due: 0 },
      { id: 2, paid: 100.25, due: 399.75 },
    ],
  );
});

test("paid or returned invoices take nothing, and the rest stays on the order", () => {
  assert.deepEqual(
    allocateOrderPayment(
      [
        { id: 1, paid: 500, due: 0 },
        { id: 2, paid: 0, due: 2530 },
      ],
      2620,
    ),
    [{ id: 2, paid: 2530, due: 0 }],
  );
  assert.deepEqual(allocateOrderPayment([], 100), []);
});
