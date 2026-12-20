import assert from "node:assert/strict";
import test from "node:test";
import { computeLineReturnableQty } from "./buyer-return-qty";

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
