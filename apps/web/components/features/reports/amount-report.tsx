"use client";

import {
  type ReportAmounts,
  reportTotals,
} from "@bikalpo-project/api/services/report-figures";
import type { ComponentProps } from "react";
import { wholeTaka } from "@/lib/phone-list";
import {
  OwnerReport,
  type ReportColumn,
  type ReportLabels,
  type ReportRow,
  reportMoney,
  showDay,
} from "./owner-report";

type AmountRow = ReportRow & ReportAmounts;

type AmountLabels = ReportLabels & {
  /** Names of the totals. */
  count: string;
  amount: string;
  net: string;
};

const amountColumn = (
  label: string,
  key: "amount" | "discount" | "net",
  className = "text-right tabular-nums",
): ReportColumn<AmountRow> => ({
  label,
  className,
  cell: (row, isMobile) =>
    isMobile ? wholeTaka(row[key]) : reportMoney(row[key]),
});

const COLUMNS: ReportColumn<AmountRow>[] = [
  {
    label: "Date",
    className: "whitespace-nowrap",
    desktopOnly: true,
    first: true,
    cell: (row) => showDay(row.day),
  },
  amountColumn("Amount", "amount"),
  amountColumn("Discount", "discount"),
  amountColumn("Net", "net", "text-right font-medium tabular-nums"),
];

/** The Sales Report and the Purchase Report: amount, discount and net. */
export function AmountReport<Row extends AmountRow>({
  labels,
  useRows,
  onOpen,
}: Pick<ComponentProps<typeof OwnerReport<Row>>, "useRows" | "onOpen"> & {
  labels: AmountLabels;
}) {
  return (
    <OwnerReport
      labels={labels}
      columns={COLUMNS}
      totalsOf={(rows) => {
        const totals = reportTotals(rows);
        return [
          { label: labels.count, value: totals.count.toLocaleString("en-IN") },
          { label: labels.amount, value: reportMoney(totals.amount) },
          { label: "Discount", value: reportMoney(totals.discount) },
          { label: "Return", value: reportMoney(totals.returned) },
          { label: labels.net, value: reportMoney(totals.net), strong: true },
        ];
      }}
      exportOf={(rows) => {
        const totals = reportTotals(rows);
        return {
          header: [
            labels.number,
            "Date",
            labels.party,
            "Amount",
            "Discount",
            "Return",
            "Net",
          ],
          lines: [
            ...rows.map((row) => [
              row.number,
              row.day,
              row.party,
              row.amount,
              row.discount,
              row.returned,
              row.net,
            ]),
            [
              "Total",
              "",
              "",
              totals.amount,
              totals.discount,
              totals.returned,
              totals.net,
            ],
          ],
        };
      }}
      useRows={useRows}
      onOpen={onOpen}
    />
  );
}
