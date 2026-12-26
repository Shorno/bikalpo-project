"use client";

import {
  type BillStatus,
  billTotals,
} from "@bikalpo-project/api/services/report-figures";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  CheckCircle2,
  CircleDashed,
  Clock,
  type LucideIcon,
  TriangleAlert,
} from "lucide-react";
import type { ComponentProps } from "react";
import { wholeTaka } from "@/lib/phone-list";
import { cn } from "@/lib/utils";
import {
  OwnerReport,
  type ReportColumn,
  type ReportLabels,
  type ReportRow,
  reportMoney,
} from "./owner-report";

type BillRow = ReportRow & {
  dueDay: string | null;
  total: number;
  due: number;
  status: BillStatus;
};

type BillLabels = ReportLabels & {
  /** Names of the totals; the first only where his drawing has it. */
  parties?: string;
  count: string;
  paid: string;
  /** The column of the bill's whole amount. */
  total: string;
};

const STATUS: Record<
  BillStatus,
  { label: string; icon: LucideIcon; className: string }
> = {
  paid: { label: "Paid", icon: CheckCircle2, className: "text-emerald-700" },
  partial: {
    label: "Partial",
    icon: CircleDashed,
    className: "text-orange-600",
  },
  unpaid: { label: "Unpaid", icon: Clock, className: "text-orange-600" },
  overdue: { label: "Overdue", icon: TriangleAlert, className: "text-red-600" },
};

/** The word on a computer, an icon in a box on a phone. */
function BillStatusLabel({
  status,
  iconOnly,
}: {
  status: BillStatus;
  iconOnly: boolean;
}) {
  const { label, icon: Icon, className } = STATUS[status];
  if (!iconOnly) return <span className={className}>{label}</span>;
  return (
    <span
      title={label}
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-md border",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** His "13 Days": how long until the bill must be paid. */
function daysToPay(dueDay: string | null) {
  if (!dueDay) return "—";
  const days = differenceInCalendarDays(parseISO(dueDay), new Date());
  if (days === 0) return "Today";
  const count = `${Math.abs(days)} Day${Math.abs(days) === 1 ? "" : "s"}`;
  return days > 0 ? count : `${count} ago`;
}

const billColumns = (total: string): ReportColumn<BillRow>[] => [
  {
    label: "Due Date",
    className: "tabular-nums",
    cell: (row) => daysToPay(row.dueDay),
  },
  {
    label: total,
    className: "text-right tabular-nums",
    desktopOnly: true,
    cell: (row) => reportMoney(row.total),
  },
  {
    label: "Due",
    className: "text-right font-medium tabular-nums",
    cell: (row, isMobile) => (
      <span className={cn(row.due > 0 && "text-orange-600")}>
        {isMobile ? wholeTaka(row.due) : reportMoney(row.due)}
      </span>
    ),
  },
  {
    label: "Status",
    className: "text-right",
    cell: (row, isMobile) => (
      <BillStatusLabel status={row.status} iconOnly={isMobile} />
    ),
  },
];

/**
 * The Accounts Payable Report and the Accounts Receivable Report: bills with
 * their due date, due and status.
 */
export function BillReport<Row extends BillRow>({
  labels,
  useRows,
  onOpen,
}: Pick<ComponentProps<typeof OwnerReport<Row>>, "useRows" | "onOpen"> & {
  labels: BillLabels;
}) {
  return (
    <OwnerReport
      labels={labels}
      columns={billColumns(labels.total)}
      totalsOf={(rows) => {
        const totals = billTotals(rows);
        return [
          ...(labels.parties
            ? [
                {
                  label: labels.parties,
                  value: new Set(
                    rows.map((row) => row.partyKey),
                  ).size.toLocaleString("en-IN"),
                },
              ]
            : []),
          { label: labels.count, value: totals.count.toLocaleString("en-IN") },
          {
            label: "Outstanding",
            value: reportMoney(totals.outstanding),
            className: totals.outstanding > 0 ? "text-orange-600" : undefined,
          },
          { label: labels.paid, value: reportMoney(totals.paid) },
          {
            label: "Overdue",
            value: reportMoney(totals.overdue),
            className: totals.overdue > 0 ? "text-red-600" : undefined,
          },
        ];
      }}
      // The seven columns of his document, the due date as a date.
      exportOf={(rows) => ({
        header: [
          labels.number,
          "Date",
          labels.party,
          "Due Date",
          labels.total,
          "Due",
          "Status",
        ],
        lines: [
          ...rows.map((row) => [
            row.number,
            row.day,
            row.party,
            row.dueDay ?? "",
            row.total,
            row.due,
            STATUS[row.status].label,
          ]),
          [
            "Total",
            "",
            "",
            "",
            rows.reduce((sum, row) => sum + row.total, 0).toFixed(2),
            billTotals(rows).outstanding,
            "",
          ],
        ],
      })}
      useRows={useRows}
      onOpen={onOpen}
    />
  );
}
