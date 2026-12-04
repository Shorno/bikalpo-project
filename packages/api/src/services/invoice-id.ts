import type { db } from "@bikalpo-project/db";
import { nextDailySerial } from "./order-id";

const ORDER_NUMBER = /^ORD-(\d{6})-(\d+)$/;

/**
 * Invoice ID (client's ID formats, 2026-12-04, and the purchase meeting):
 * INV-<order's YYMMDD>-<invoice no.>-<order serial>, e.g. INV-261202-1-00125
 * and INV-261202-2-00125 for the first two invoices of ORD-261202-00125.
 * An order keeps its number however many invoices it gets, and on the
 * buyer's side the invoice number is the PO number.
 */
export function formatInvoiceId(orderNumber: string, sequence: number) {
  const match = ORDER_NUMBER.exec(orderNumber);
  if (!match) return null;
  return `INV-${match[1]}-${sequence}-${match[2]}`;
}

/**
 * The next invoice number for an order, or null for an order made before
 * Order IDs had a serial (callers keep their old numbering for those).
 * Pass the transaction that creates the invoice, so one that rolls back
 * does not skip a number in the order's 1, 2, 3.
 */
export async function nextOrderInvoiceNumber(
  orderNumber: string,
  executor?: Pick<typeof db, "insert">,
) {
  if (!ORDER_NUMBER.test(orderNumber)) return null;
  const sequence = await nextDailySerial(`INV-${orderNumber}`, executor);
  return formatInvoiceId(orderNumber, sequence);
}
