/**
 * Shorter values for the phone lists, where every column holds one value and
 * must show it whole.
 */

/** Whole taka without the sign. */
export const wholeTaka = (value: number) =>
  value.toLocaleString("en-IN", { maximumFractionDigits: 0 });

/** An order, invoice or purchase number without its prefix. */
export const shortNumber = (value: string) =>
  value.replace(/^(INV|ORD|MP)-/, "");

/** SELLER-2026-000001 as 2026-000001; SUP-0001 stays as it is. */
export const shortPartyId = (value: string) =>
  value.replace(/^[A-Z]+-(?=\d{4}-)/, "");
