import { dhakaDateString } from "../utils/date";
import { financialEntries } from "./financial-overview";
import { monthsBetween, profitLossMonths } from "./profit-loss-report-figures";

/**
 * Reports > Profit & Loss (client's CONSUMER document and report.pdf,
 * 2026-12-27): month by month, up to this one. It reads what Finance reads,
 * so its Net Profit is the same as there.
 */
export async function profitLossReport(
  owner: { ownerId: string; ownerType: "shop" | "warehouse" },
  { startDate, endDate }: { startDate: string; endDate: string },
  now = new Date(),
) {
  const today = dhakaDateString(now);
  const last = endDate < today ? endDate : today;
  const months = monthsBetween(startDate, last);
  if (months.length === 0) return [];
  const entries = await financialEntries(owner, {
    startDate,
    endDate: last,
    from: new Date(`${startDate}T00:00:00.000+06:00`),
    to: new Date(`${last}T23:59:59.999+06:00`),
  });
  return profitLossMonths(entries, months);
}
