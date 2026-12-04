import { type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { localDateStamp } from "../utils/date";

/**
 * Bill ID (client's ID formats, 2026-12-04): BL-YYMMDD-Serial, e.g.
 * BL-261202-00125 for the 125th bill on 2 Dec 2026. The serial restarts
 * every day and counts per seller (still to confirm with the client).
 */
export const BILL_SERIAL_WIDTH = 5;

/** "BL-261202-" for 2 Dec 2026, by the server's local date. */
export function billIdPrefix(date: Date = new Date()) {
  return `BL-${localDateStamp(date).slice(2)}-`;
}

export function formatBillId(prefix: string, serial: number) {
  return `${prefix}${String(serial).padStart(BILL_SERIAL_WIDTH, "0")}`;
}

/**
 * The day's highest serial among the bill numbers in `column`, or 0.
 * Taking the highest rather than counting means a bill number typed by
 * hand, or one shared by several rows, never makes the next one repeat.
 */
export function maxBillSerial(column: AnyPgColumn, prefix: string): SQL<number> {
  return sql<number>`coalesce(max(substring(${column} from ${`^${prefix}(\\d+)$`})::int), 0)`;
}
