import assert from "node:assert/strict";
import test from "node:test";
import { invoiceDue } from "./invoice-balance";

test("cash on delivery kept only as an order payment leaves nothing due", () => {
  assert.equal(invoiceDue({ saved: 46820, unpaid: 0, collected: 0 }), 0);
});

test("an older invoice paid with no payment record leaves nothing due", () => {
  assert.equal(invoiceDue({ saved: 0, unpaid: 16930, collected: 0 }), 0);
});

test("a part payment and what a rider collected both come off", () => {
  assert.equal(invoiceDue({ saved: 1350, unpaid: 1350, collected: 0 }), 1350);
  assert.equal(invoiceDue({ saved: 1000, unpaid: 1000, collected: 400 }), 600);
  assert.equal(invoiceDue({ saved: 400, unpaid: 400, collected: 1000 }), 0);
});
