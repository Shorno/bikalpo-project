import { describe, expect, it, mock } from "bun:test";

// The format needs no database; keep the env check out of this test.
mock.module("@bikalpo-project/db", () => ({ db: {} }));
const { formatOrderId, orderIdDay } = await import("./order-id");

describe("order ID", () => {
  it("follows ORD-YYMMDD-Serial", () => {
    const day = orderIdDay(new Date(2026, 11, 2, 12));
    expect(day).toBe("ORD-261202");
    expect(formatOrderId(day, 125)).toBe("ORD-261202-00125");
    expect(formatOrderId(day, 1)).toBe("ORD-261202-00001");
  });
});
