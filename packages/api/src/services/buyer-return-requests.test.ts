import assert from "node:assert/strict";
import test from "node:test";
import {
  allocateReturnSettlement,
  computeLineReturnableQty,
  invoiceIdsLeftToReturn,
} from "./buyer-return-qty";

test("returnable qty is the invoice line minus units already in returns", () => {
  assert.equal(
    computeLineReturnableQty({ invoiceLineQty: 8, alreadyInReturns: 3 }),
    5,
  );
  assert.equal(
    computeLineReturnableQty({ invoiceLineQty: 4, alreadyInReturns: 0 }),
    4,
  );
  assert.equal(
    computeLineReturnableQty({ invoiceLineQty: 2, alreadyInReturns: 5 }),
    0,
  );
});

test("invoices with nothing left to return are left out", () => {
  const left = (
    byItem: Array<[number, number]>,
    byInvoiceItem: Array<[string, number]>,
  ) => [
    ...invoiceIdsLeftToReturn({
      // Invoices 1 and 2 deliver the same order line in two parts.
      invoices: [
        { id: 1, items: [{ orderItemId: 10, quantity: 3 }] },
        {
          id: 2,
          items: [
            { orderItemId: 10, quantity: 2 },
            { orderItemId: 11, quantity: 1 },
          ],
        },
        { id: 3, items: [{ orderItemId: null, quantity: 4 }] },
      ],
      byItem: new Map(byItem),
      byInvoiceItem: new Map(byInvoiceItem),
    }),
  ];
  assert.deepEqual(left([], []), [1, 2]);
  // Invoice 1 fully returned.
  assert.deepEqual(left([[10, 3]], [["1:10", 3]]), [2]);
  // One unit still left on invoice 1.
  assert.deepEqual(left([[10, 2]], [["1:10", 2]]), [1, 2]);
  // One of two products left on invoice 2.
  assert.deepEqual(left([[10, 2]], [["2:10", 2]]), [1, 2]);
  // Whole order line taken by a return made from the order.
  assert.deepEqual(left([[10, 5]], []), [2]);
});

test("settlement comes off dues oldest first, then is owed back", () => {
  const invoices = [
    { id: 1, due: 1000, paid: 0 },
    { id: 2, due: 0, paid: 3000 },
    { id: 3, due: 1500, paid: 500 },
  ];
  assert.deepEqual(
    allocateReturnSettlement({ invoices, amount: 2000, capRefundAtPaid: true }),
    {
      takes: [
        { id: 1, take: 1000 },
        { id: 3, take: 1000 },
      ],
      reversal: 2000,
      refund: 0,
    },
  );
  assert.deepEqual(
    allocateReturnSettlement({ invoices, amount: 4000, capRefundAtPaid: true }),
    {
      takes: [
        { id: 1, take: 1000 },
        { id: 3, take: 1500 },
      ],
      reversal: 2500,
      refund: 1500,
    },
  );
});

test("refund is capped at paid only for invoice and order returns", () => {
  const invoices = [{ id: 1, due: 0, paid: 500 }];
  assert.equal(
    allocateReturnSettlement({ invoices, amount: 800, capRefundAtPaid: true })
      .refund,
    500,
  );
  assert.equal(
    allocateReturnSettlement({ invoices, amount: 800, capRefundAtPaid: false })
      .refund,
    800,
  );
});
