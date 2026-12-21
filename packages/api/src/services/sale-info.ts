import { manualCustomerCode, sellerCodes } from "../routers/customer-pages";

/**
 * The Info block of a Sales View (client layout 2026-12-21): Customer with
 * its User ID, Mobile, Date, Ref, Location, Payment and Status.
 */

/** The customer's User ID: an application number, or CUS-#### for a POS customer. */
export async function saleCustomerCode(input: {
  userId?: string | null;
  posCustomer?: {
    id: number;
    isDefault: boolean;
    linkedUserId: string | null;
  } | null;
}) {
  const userId = input.userId ?? input.posCustomer?.linkedUserId ?? null;
  if (userId) {
    const code = (await sellerCodes([userId])).get(userId);
    if (code) return code;
  }
  if (input.posCustomer && !input.posCustomer.isDefault) {
    return manualCustomerCode(input.posCustomer.id);
  }
  return null;
}

/** "Paid · Cash", "Partial · Bank" or "Due". */
export function salePaymentLabel(
  total: number,
  paid: number,
  method: string | null,
) {
  const state =
    total <= 0 || paid >= total - 0.005 ? "Paid" : paid > 0 ? "Partial" : "Due";
  return method && state !== "Due" ? `${state} · ${method}` : state;
}

/** "Mirpur-10, Dhaka" from the parts a sale or order keeps. */
export function saleLocation(parts: Array<string | null | undefined>) {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const part of parts) {
    const value = part?.trim();
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    kept.push(value);
  }
  return kept.length ? kept.join(", ") : null;
}
