import { describe, expect, it, mock } from "bun:test";

// The format needs no database; keep the env check out of this test.
mock.module("@bikalpo-project/db", () => ({ db: {} }));
const { formatInvoiceId } = await import("./invoice-id");

describe("invoice ID", () => {
  it("carries the order's date and serial with the invoice number", () => {
    expect(formatInvoiceId("ORD-261202-00125", 1)).toBe("INV-261202-1-00125");
    expect(formatInvoiceId("ORD-261202-00125", 2)).toBe("INV-261202-2-00125");
  });

  it("leaves orders from before Order IDs had a serial alone", () => {
    expect(formatInvoiceId("ORD-261202-AB12CD", 1)).toBeNull();
    expect(formatInvoiceId("WO-1733290000000-ABCD", 1)).toBeNull();
  });
});
