"use client";

import type { PayableReportRow } from "@bikalpo-project/api/services/report-figures";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { useState } from "react";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import { SupplierPayDialog } from "@/components/features/suppliers/supplier-pay-dialog";
import {
  SUPPLIER_PORTALS,
  type SupplierPortal,
} from "@/components/features/suppliers/supplier-portal";
import { Button } from "@/components/ui/button";
import { orpc } from "@/utils/orpc";
import { BillReport } from "./bill-report";
import type { ReportDates, ReportRow } from "./owner-report";

type Bill = ReportRow & PayableReportRow;

const LABELS = {
  title: "Accounts Payable Report",
  party: "Supplier",
  everyone: "All Suppliers",
  number: "Bill No.",
  shortNumber: "Bill No.",
  count: "Total Bills",
  paid: "Paid",
  total: "Total Bill",
  noun: "bill",
  empty: "No supplier bills in these dates.",
  file: "accounts-payable-report",
};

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
      <BillReport labels={LABELS} useRows={usePayables} onOpen={setViewing} />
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
