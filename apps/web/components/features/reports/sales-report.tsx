"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type ComponentProps, useState } from "react";
import {
  SaleDetailDialog,
  type SaleRef,
} from "@/components/features/sales/sales-page";
import { orpc } from "@/utils/orpc";
import { AmountReport } from "./amount-report";
import type { ReportDates } from "./owner-report";

const LABELS = {
  title: "Sales Report",
  party: "Customer",
  everyone: "All Customers",
  number: "Invoice No",
  shortNumber: "Invoice",
  count: "Total Invoice",
  amount: "Total Sales",
  net: "Net Sales",
  noun: "invoice",
  empty: "No sales in these dates.",
  file: "sales-report",
};

const useSales = (dates: ReportDates) =>
  useQuery({
    ...orpc.ownerReports.sales.queryOptions({ input: dates }),
    placeholderData: keepPreviousData,
    select: ({ rows }) =>
      rows.map((row) => ({
        ...row,
        key: `${row.kind}:${row.id}`,
        number: row.invoiceNumber,
        partyKey: row.customerKey,
        party: row.customer,
      })),
  });

/** A row opens the invoice, in the window of the Sales page. */
export function SalesReport({
  detailKey,
  loadDetail,
}: Pick<ComponentProps<typeof SaleDetailDialog>, "detailKey" | "loadDetail">) {
  const [sale, setSale] = useState<SaleRef | null>(null);
  return (
    <>
      <AmountReport
        labels={LABELS}
        useRows={useSales}
        onOpen={(row) => setSale({ kind: row.kind, id: row.id })}
      />
      <SaleDetailDialog
        sale={sale}
        detailKey={detailKey}
        loadDetail={loadDetail}
        onClose={() => setSale(null)}
      />
    </>
  );
}
