/**
 * The figures and trend of the Overview card, the same for Purchase Orders
 * and Sales (client 2026-12-23), so the two always count alike.
 */

export type OverviewPeriod = "month" | "year";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Start of this period and of the one before, and the chart's buckets. */
export function overviewPeriods(period: OverviewPeriod, now: Date) {
  const year = now.getFullYear();
  const month = now.getMonth();
  if (period === "year") {
    // The last 12 months, this one included, not the calendar year
    // (client 2026-12-08). The previous period is the 12 months before.
    return {
      start: new Date(year, month - 11, 1),
      previousStart: new Date(year, month - 23, 1),
      buckets: Array.from({ length: 12 }, (_, index) => {
        const start = new Date(year, month - 11 + index, 1);
        return {
          label: `${MONTHS[start.getMonth()]} '${String(start.getFullYear()).slice(-2)}`,
          start,
          end: new Date(year, month - 10 + index, 1),
        };
      }),
    };
  }
  const monthLabel = MONTHS[month];
  return {
    start: new Date(year, month, 1),
    previousStart: new Date(year, month - 1, 1),
    buckets: Array.from({ length: now.getDate() }, (_, index) => ({
      label: `${monthLabel}-${String(index + 1).padStart(2, "0")}`,
      start: new Date(year, month, index + 1),
      end: new Date(year, month, index + 2),
    })),
  };
}

function percentChange(current: number, previous: number) {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** One order or POS sale since the start of the previous period. */
export type OverviewRow = {
  createdAt: Date;
  total: number;
  due: number;
  delivered: boolean;
};

export function overviewFigures(
  rows: OverviewRow[],
  { start, buckets }: ReturnType<typeof overviewPeriods>,
) {
  const current = rows.filter((row) => row.createdAt >= start);
  const previous = rows.filter((row) => row.createdAt < start);
  const sum = (list: OverviewRow[], pick: (row: OverviewRow) => number) =>
    list.reduce((total, row) => total + pick(row), 0);
  const due = sum(current, (row) => row.due);

  return {
    value: sum(current, (row) => row.total),
    count: current.length,
    due,
    dueChangePercent: percentChange(
      due,
      sum(previous, (row) => row.due),
    ),
    trend: buckets.map((bucket) => {
      const inBucket = current.filter(
        (row) => row.createdAt >= bucket.start && row.createdAt < bucket.end,
      );
      const open = inBucket.filter((row) => !row.delivered);
      return {
        date: bucket.label,
        value: sum(inBucket, (row) => row.total),
        pending: sum(open, (row) => row.total),
        pendingOrders: open.length,
      };
    }),
  };
}
