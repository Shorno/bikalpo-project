"use client";

import type { ReceivableReportRow } from "@bikalpo-project/api/services/report-figures";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  CUSTOMER_PORTALS,
  type CustomerPortal,
} from "@/components/features/customers/customer-portal";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import { Button } from "@/components/ui/button";
import { orpc } from "@/utils/orpc";
import { BillReport } from "./bill-report";
import type { ReportDates, ReportRow } from "./owner-report";

const LABELS = {
  title: "Accounts Receivable Report",
  party: "Customer",
  everyone: "All Customers",
  number: "Invoice No.",
  shortNumber: "Invoice",
  parties: "Total Customers",
  count: "Total Invoices",
  paid: "Received",
  total: "Invoice",
  noun: "invoice",
  empty: "No customer invoices in these dates.",
  file: "accounts-receivable-report",
};

const useReceivables = (dates: ReportDates) =>
  useQuery({
    ...orpc.ownerReports.receivables.queryOptions({ input: dates }),
    placeholderData: keepPreviousData,
    select: ({ rows }) =>
      rows.map((row) => ({
        ...row,
        key: `${row.kind}:${row.id}`,
        partyKey: row.customerKey,
        party: row.customer,
      })),
  });

/**
 * A row opens the invoice. Payment under it leads to the customer's page, the
 * one place a customer's due is paid (user 2026-12-24).
 */
export function ReceivableReport({ portal }: { portal: CustomerPortal }) {
  const [viewing, setViewing] = useState<
    (ReportRow & ReceivableReportRow) | null
  >(null);
  return (
    <>
      <BillReport
        labels={LABELS}
        useRows={useReceivables}
        onOpen={setViewing}
      />
      <InvoicePreviewDialog
        invoiceId={viewing?.kind === "invoice" ? viewing.id : null}
        posSaleId={viewing?.kind === "pos" ? viewing.id : null}
        action={
          viewing && viewing.due > 0 ? (
            <Button asChild>
              <Link
                href={CUSTOMER_PORTALS[portal].detailHref(viewing.customerKey)}
              >
                <CreditCard className="size-4" />
                Payment
              </Link>
            </Button>
          ) : null
        }
        onClose={() => setViewing(null)}
      />
    </>
  );
}
