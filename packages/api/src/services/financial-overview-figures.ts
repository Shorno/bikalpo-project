/** The totals and graph of Financial Overview, from dated entries. */
import { cashOverShort } from "./daybook-day";

/** The ready-made date filters (user 2026-12-24), and a range of their own. */
export const FINANCIAL_OVERVIEW_PERIODS = [
  "today",
  "last_7_days",
  "last_30_days",
  "this_month",
  "last_month",
  "last_6_months",
  "last_12_months",
  "this_year",
  "custom",
] as const;

export type FinancialOverviewInput = {
  period: (typeof FINANCIAL_OVERVIEW_PERIODS)[number];
  /** "YYYY-MM-DD", for custom. */
  startDate?: string;
  endDate?: string;
};

export type FinancialEntry = {
  /** "YYYY-MM-DD" in Bangladesh. */
  day: string;
  /**
   * goods: what the sold goods cost. cash_short: Cash Over & Short, a minus
   * when cash was over.
   */
  kind: "income" | "goods" | "other" | "cash_short";
  /** Negative for a return. */
  amount: number;
  /** Counts as one invoice (income) or one bill (expense). */
  document: boolean;
  /** The part of an income that is not goods, such as the delivery charge. */
  others?: number;
  /** Income taken off because the goods came back. */
  returned?: boolean;
};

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

const round = (value: number) => Math.round(value * 100) / 100;
const pad = (value: number) => String(value).padStart(2, "0");

/** Beyond this many days the graph goes by month. */
const LONGEST_DAILY_GRAPH = 62;

const utcDay = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);

/** Also fills the two date boxes of a report. */
export function periodDates(input: FinancialOverviewInput, today: string) {
  const [year = 0, month = 1, day = 1] = today.split("-").map(Number);
  // Months count from 0 here; day 0 is the last day of the month before.
  const thisMonth = month - 1;
  switch (input.period) {
    case "today":
      return { startDate: today, endDate: today };
    case "last_7_days":
      return { startDate: utcDay(year, thisMonth, day - 6), endDate: today };
    case "last_30_days":
      return { startDate: utcDay(year, thisMonth, day - 29), endDate: today };
    case "this_month":
      return {
        startDate: utcDay(year, thisMonth, 1),
        endDate: utcDay(year, thisMonth + 1, 0),
      };
    case "last_month":
      return {
        startDate: utcDay(year, thisMonth - 1, 1),
        endDate: utcDay(year, thisMonth, 0),
      };
    // Whole months with this one included, as the Sales overview counts a
    // year (client 2026-12-08).
    case "last_6_months":
      return { startDate: utcDay(year, thisMonth - 5, 1), endDate: today };
    case "last_12_months":
      return { startDate: utcDay(year, thisMonth - 11, 1), endDate: today };
    case "this_year":
      return { startDate: `${year}-01-01`, endDate: `${year}-12-31` };
    case "custom": {
      const start = input.startDate ?? today;
      const end = input.endDate ?? start;
      return start <= end
        ? { startDate: start, endDate: end }
        : { startDate: end, endDate: start };
    }
  }
}

/**
 * The days the totals cover, and the graph over them: by day for a short
 * range, by month for a long one. One day alone draws no line, so it shows
 * its year, January to December, as the client drew it for Today.
 */
export function financialOverviewRange(
  input: FinancialOverviewInput,
  today: string,
) {
  const totals = periodDates(input, today);
  const year = totals.startDate.slice(0, 4);
  const graph =
    totals.startDate === totals.endDate
      ? { startDate: `${year}-01-01`, endDate: `${year}-12-31` }
      : totals;
  const from = Date.parse(graph.startDate);
  const days = (Date.parse(graph.endDate) - from) / 86_400_000 + 1;
  const buckets: Array<{ key: string; label: string }> = [];

  if (days <= LONGEST_DAILY_GRAPH) {
    for (let index = 0; index < days; index++) {
      const key = new Date(from + index * 86_400_000)
        .toISOString()
        .slice(0, 10);
      buckets.push({
        key,
        label: `${Number(key.slice(8))} ${MONTHS[Number(key.slice(5, 7)) - 1]}`,
      });
    }
  } else {
    const oneYear = graph.endDate.startsWith(graph.startDate.slice(0, 4));
    let [bucketYear = 0, bucketMonth = 1] = graph.startDate
      .split("-")
      .map(Number);
    for (;;) {
      const key = `${bucketYear}-${pad(bucketMonth)}`;
      if (key > graph.endDate.slice(0, 7)) break;
      const name = MONTHS[bucketMonth - 1] ?? "";
      buckets.push({
        key,
        label: oneYear ? name : `${name} '${String(bucketYear).slice(-2)}`,
      });
      bucketYear += bucketMonth === 12 ? 1 : 0;
      bucketMonth = (bucketMonth % 12) + 1;
    }
  }
  return { today, totals, graph, buckets };
}

function sums(entries: FinancialEntry[]) {
  const total = (kind: FinancialEntry["kind"]) =>
    entries.reduce(
      (sum, entry) => (entry.kind === kind ? sum + entry.amount : sum),
      0,
    );
  const cash = cashOverShort(total("cash_short"));
  const income = total("income") + cash.income;
  const goods = total("goods");
  const other = total("other") + cash.expense;
  return {
    income: round(income),
    goods: round(goods),
    other: round(other),
    expense: round(goods + other),
    profit: round(income - goods - other),
  };
}

export function financialOverviewFigures(
  entries: FinancialEntry[],
  range: ReturnType<typeof financialOverviewRange>,
) {
  const inPeriod = entries.filter(
    (entry) =>
      entry.day >= range.totals.startDate && entry.day <= range.totals.endDate,
  );
  const totals = sums(inPeriod);
  const documents = inPeriod.filter((entry) => entry.document);
  const invoices = documents.filter((entry) => entry.kind === "income").length;

  return {
    ...range.totals,
    income: { total: totals.income, invoices },
    expense: {
      total: totals.expense,
      goods: totals.goods,
      other: totals.other,
      bills: documents.length - invoices,
    },
    net: {
      total: totals.profit,
      /** Null when nothing was earned: there is nothing to compare with. */
      percent:
        totals.income > 0 ? round((totals.profit / totals.income) * 100) : null,
    },
    trend: range.buckets.map((bucket) => {
      // The lines stop at today instead of dropping to zero after it.
      if (bucket.key > range.today.slice(0, bucket.key.length)) {
        return {
          date: bucket.label,
          income: null,
          expense: null,
          profit: null,
        };
      }
      const { income, expense, profit } = sums(
        entries.filter(
          (entry) =>
            entry.day.startsWith(bucket.key) &&
            entry.day >= range.graph.startDate &&
            entry.day <= range.graph.endDate,
        ),
      );
      return { date: bucket.label, income, expense, profit };
    }),
  };
}
