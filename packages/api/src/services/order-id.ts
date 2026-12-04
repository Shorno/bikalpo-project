import { db } from "@bikalpo-project/db";
import { documentSequence } from "@bikalpo-project/db/schema";
import { sql } from "drizzle-orm";
import { localDateStamp } from "../utils/date";

/**
 * Order ID (client's ID formats, 2026-12-04): ORD-YYMMDD-Serial, e.g.
 * ORD-261202-00125 for the 125th order on 2 Dec 2026. Order numbers are
 * unique across Bikalpo, so the daily serial is one count for every
 * order: customer, retailer-to-wholesaler and wholesaler-to-wholesaler.
 */
export const ORDER_SERIAL_WIDTH = 5;

/** "ORD-261202" for 2 Dec 2026, by the server's local date. */
export function orderIdDay(date: Date = new Date()) {
  return `ORD-${localDateStamp(date).slice(2)}`;
}

export function formatOrderId(day: string, serial: number) {
  return `${day}-${String(serial).padStart(ORDER_SERIAL_WIDTH, "0")}`;
}

/**
 * The next serial for `key`, starting at 1. One upsert, so concurrent
 * callers each get their own. It runs on its own rather than inside the
 * caller's transaction: a lock held for a whole checkout would make every
 * other order wait, and a checkout that fails only leaves a gap.
 */
export async function nextDailySerial(key: string) {
  const [row] = await db
    .insert(documentSequence)
    .values({ key, value: 1 })
    .onConflictDoUpdate({
      target: documentSequence.key,
      set: { value: sql`${documentSequence.value} + 1` },
    })
    .returning({ value: documentSequence.value });
  if (!row) throw new Error(`No serial for ${key}`);
  return row.value;
}

export async function nextOrderNumber(date: Date = new Date()) {
  const day = orderIdDay(date);
  return formatOrderId(day, await nextDailySerial(day));
}
