import assert from "node:assert/strict";
import test from "node:test";
import { computeLineReturnableQty } from "./buyer-return-qty";

test("returnable qty respects delivered, returned, open requests, and invoice cap", () => {
  assert.equal(
    computeLineReturnableQty({
      deliveredQty: 10,
      returnedQty: 2,
      reservedInOpenReturns: 3,
      invoiceLineQty: 8,
    }),
    5,
  );
  assert.equal(
    computeLineReturnableQty({
      deliveredQty: 10,
      returnedQty: 0,
      reservedInOpenReturns: 0,
      invoiceLineQty: 4,
    }),
    4,
  );
});