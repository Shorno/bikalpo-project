/**
 * Estimate totals (client 2026-12-14): the discount is entered as a % or a
 * Taka amount, VAT / Tax is a Taka amount added after the discount, and an
 * effective discount above 5% needs the warehouse's approval.
 */

export type EstimateDiscountType = "percent" | "amount";

export const ESTIMATE_APPROVAL_DISCOUNT_PERCENT = 5;

const round2 = (value: number) => Math.round(value * 100) / 100;
const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(Number.isFinite(value) ? value : 0, min), max);

export function estimateTotals({
  subtotal,
  discountType,
  discountPercent = 0,
  discountAmount = 0,
  vat = 0,
}: {
  subtotal: number;
  discountType: EstimateDiscountType;
  discountPercent?: number;
  discountAmount?: number;
  vat?: number;
}) {
  const base = Math.max(0, subtotal);
  const amount =
    discountType === "amount"
      ? clamp(discountAmount, 0, base)
      : (base * clamp(discountPercent, 0, 100)) / 100;
  const percent =
    discountType === "amount"
      ? base > 0
        ? (amount / base) * 100
        : 0
      : clamp(discountPercent, 0, 100);
  const vatAmount = Math.max(0, Number.isFinite(vat) ? vat : 0);
  const roundedPercent = round2(percent);

  return {
    discountType,
    discountAmount: round2(amount),
    discountPercent: roundedPercent,
    vat: round2(vatAmount),
    total: round2(base - amount + vatAmount),
    needsApproval: roundedPercent > ESTIMATE_APPROVAL_DISCOUNT_PERCENT,
  };
}
