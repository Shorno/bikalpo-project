import assert from "node:assert/strict";
import test from "node:test";
import { hideHandoverCodes } from "./handover-code";

test("blanks the codes at any depth and keeps the rest", () => {
  const at = new Date();
  assert.deepEqual(
    hideHandoverCodes({
      id: 1,
      deliveryOtp: "1234",
      invoices: [{ completionOtp: "5678", createdAt: at, items: [1, null] }],
    }),
    {
      id: 1,
      deliveryOtp: null,
      invoices: [{ completionOtp: null, createdAt: at, items: [1, null] }],
    },
  );
});
