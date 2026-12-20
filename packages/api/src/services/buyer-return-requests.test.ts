import assert from "node:assert/strict";
import test from "node:test";
import {
  allocateReturnSettlement,
  computeLineReturnableQty,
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
