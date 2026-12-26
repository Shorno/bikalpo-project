"use client";

import {
  ArrowRightIcon,
  BarChart3Icon,
  FileTextIcon,
  ReceiptTextIcon,
} from "lucide-react";
import Link from "next/link";

const reportCards = [
  {
    description: "Invoice totals, discounts, returns, and net sales.",
    href: "/dashboard/reports/sales",
    icon: BarChart3Icon,
    title: "Sales Report",
  },
  {
    description: "Purchase orders, supplier totals, returns, and net purchase.",
    href: "/dashboard/reports/purchase",
    icon: FileTextIcon,
    title: "Purchase Report",
  },
  {
    description:
      "Supplier bills, outstanding balances, paid, and overdue dues.",
    href: "/dashboard/reports/accounts-payable",
    icon: ReceiptTextIcon,
    title: "Accounts Payable Report",
  },
  {
    description: "Customer invoices, received amounts, open dues, and overdue.",
    href: "/dashboard/reports/accounts-receivable",
    icon: ReceiptTextIcon,
    title: "Accounts Receivable Report",
  },
  {
    description: "Monthly income, purchase, expenses, and net profitability.",
    href: "/dashboard/reports/profit-loss",
    icon: BarChart3Icon,
    title: "Profit & Loss Report",
  },
];

export function ReportsIndexPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg border bg-white text-blue-700 shadow-sm">
          <FileTextIcon className="size-5" />
        </div>
        <h1 className="text-2xl font-bold uppercase tracking-wide text-slate-950">
          Reports
        </h1>
      </div>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {reportCards.map((report) => (
          <Link
            className="group rounded-lg border bg-white p-4 shadow-sm transition hover:border-blue-200 hover:bg-blue-50/40"
            href={report.href}
            key={report.href}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-blue-100 group-hover:text-blue-700">
                  <report.icon className="size-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold text-slate-950">
                    {report.title}
                  </h2>
                  <p className="mt-1 text-sm leading-5 text-slate-500">
                    {report.description}
                  </p>
                </div>
              </div>
              <ArrowRightIcon className="mt-1 size-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-700" />
            </div>
          </Link>
        ))}
      </section>
    </div>
  );
}
