import { describe, expect, it } from "bun:test";
import { billIdPrefix, formatBillId } from "./bill-id";

describe("bill ID", () => {
  it("follows BL-YYMMDD-Serial", () => {
    const prefix = billIdPrefix(new Date(2026, 11, 2, 12));
    expect(prefix).toBe("BL-261202-");
    expect(formatBillId(prefix, 125)).toBe("BL-261202-00125");
    expect(formatBillId(prefix, 1)).toBe("BL-261202-00001");
  });

});
