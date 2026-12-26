"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { orpc } from "@/utils/orpc";
import { AmountReport } from "./amount-report";
import type { ReportDates } from "./owner-report";

const LABELS = {
  title: "Purchase Report",
  party: "Supplier",
  everyone: "All Suppliers",
  number: "PO No.",
  shortNumber: "PO No.",
  count: "Total Purchase Orders",
  amount: "Total Purchase",
  net: "Net Purchase",
  noun: "order",
  empty: "No purchases in these dates.",
  file: "purchase-report",
};

const usePurchases = (dates: ReportDates) =>
  useQuery({
    ...orpc.ownerReports.purchases.queryOptions({ input: dates }),
    placeholderData: keepPreviousData,
    select: ({ rows }) =>
      rows.map((row) => ({
        ...row,
        key: `${row.kind}:${row.id}`,
        partyKey: row.supplierKey,
        party: row.supplier,
      })),
  });

/** A row opens the purchase order's own page. */
export function PurchaseReport({
  orderBase,
  manualBase,
}: {
  /** Order pages live at `${orderBase}/${id}`. */
  orderBase: string;
  manualBase: string;
}) {
  const router = useRouter();
  return (
    <AmountReport
      labels={LABELS}
      useRows={usePurchases}
      onOpen={(row) =>
        router.push(
          `${row.kind === "manual" ? manualBase : orderBase}/${row.id}`,
        )
      }
    />
  );
}
