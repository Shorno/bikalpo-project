"use client";

import {
  type BillStatus,
  billTotals,
  type PayableReportRow,
} from "@bikalpo-project/api/services/report-figures";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  type LucideIcon,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import { SupplierPayDialog } from "@/components/features/suppliers/supplier-pay-dialog";
import {
  SUPPLIER_PORTALS,
  type SupplierPortal,
} from "@/components/features/suppliers/supplier-portal";
import { Button } from "@/components/ui/button";
import { wholeTaka } from "@/lib/phone-list";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";
import {
  OwnerReport,
  type ReportColumn,
  type ReportDates,
  type ReportRow,
  reportMoney,
} from "./owner-report";

type Bill = ReportRow & PayableReportRow;

const LABELS = {
  title: "Accounts Payable Report",
  party: "Supplier",
  everyone: "All Suppliers",
  number: "Bill No.",
  shortNumber: "Bill No.",
  noun: "bill",
  empty: "No supplier bills in these dates.",
  file: "accounts-payable-report",
};

const STATUS: Record<
  BillStatus,
  { label: string; icon: LucideIcon; className: string }
> = {
  paid: { label: "Paid", icon: CheckCircle2, className: "text-emerald-700" },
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

const COLUMNS: ReportColumn<Bill>[] = [
  {
    label: "Due Date",
    className: "tabular-nums",
    cell: (row) => daysToPay(row.dueDay),
  },
  {
    label: "Total Bill",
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

function totalsOf(rows: Bill[]) {
  const totals = billTotals(rows);
  return [
    { label: "Total Bills", value: totals.count.toLocaleString("en-IN") },
    {
      label: "Outstanding",
      value: reportMoney(totals.outstanding),
      className: totals.outstanding > 0 ? "text-orange-600" : undefined,
    },
    { label: "Paid", value: reportMoney(totals.paid) },
    {
      label: "Overdue",
      value: reportMoney(totals.overdue),
      className: totals.overdue > 0 ? "text-red-600" : undefined,
    },
  ];
}

/** The seven columns of his document, the due date as a date. */
const exportOf = (rows: Bill[]) => ({
  header: [
    "Bill No.",
    "Date",
    "Supplier",
    "Due Date",
    "Total Bill",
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
});

const usePayables = (dates: ReportDates) =>
  useQuery({
    ...orpc.ownerReports.payables.queryOptions({ input: dates }),
    placeholderData: keepPreviousData,
    select: ({ rows }) =>
      rows.map((row) => ({
        ...row,
        key: `${row.kind}:${row.id}`,
        partyKey: row.supplierKey,
        party: row.supplier,
      })),
  });

/**
 * A row opens the bill; one with a due has Payment under it, as in the "Bill"
 * window of his document.
 */
export function PayableReport({ portal }: { portal: SupplierPortal }) {
  const queryClient = useQueryClient();
  const [viewing, setViewing] = useState<Bill | null>(null);
  const [paying, setPaying] = useState<Bill | null>(null);
  // A wholesaler is paid by order, a hand-entered bill by itself.
  const target = paying
    ? {
        id: paying.orderId ?? paying.id,
        number: paying.orderId ? paying.orderNumber : paying.number,
        date: paying.day,
        due: paying.due,
      }
    : null;
  return (
    <>
      <OwnerReport
        labels={LABELS}
        columns={COLUMNS}
        totalsOf={totalsOf}
        exportOf={exportOf}
        useRows={usePayables}
        onOpen={setViewing}
      />
      <InvoicePreviewDialog
        invoiceId={viewing?.kind === "invoice" ? viewing.id : null}
        manualPurchaseId={viewing?.kind === "manual" ? viewing.id : null}
        action={
          viewing && viewing.due > 0 ? (
            <Button
              onClick={() => {
                setPaying(viewing);
                setViewing(null);
              }}
            >
              <CreditCard className="size-4" />
              Payment
            </Button>
          ) : null
        }
        onClose={() => setViewing(null)}
      />
      <SupplierPayDialog
        supplierKind={paying?.kind === "manual" ? "manual" : "connected"}
        supplierName={paying?.party ?? ""}
        purchases={target ? [target] : []}
        purchaseId={target?.id ?? null}
        invoiceId={paying?.kind === "invoice" ? paying.id : undefined}
        onClose={() => setPaying(null)}
        onPaid={() => {
          for (const queryKey of [
            orpc.ownerReports.key(),
            orpc.supplierPayment.key(),
            orpc.finance.key(),
            [SUPPLIER_PORTALS[portal].queryRoot, "supplierPage"],
          ]) {
            void queryClient.invalidateQueries({ queryKey });
          }
        }}
      />
    </>
  );
}
