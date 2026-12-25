"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Eye, Search } from "lucide-react";
import Link from "next/link";
import { Fragment, useState } from "react";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import {
  LIST_PAGE_SIZE,
  ListFooter,
} from "@/components/features/lists/list-footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";
import {
  CUSTOMER_PORTALS,
  CUSTOMER_QUERY_ROOT,
  type CustomerPortal,
} from "./customer-portal";

const money = (value: number) =>
  `৳ ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** The phone's narrow amount columns, as in the other lists. */
const wholeTaka = (value: number) =>
  value.toLocaleString("en-IN", { maximumFractionDigits: 0 });

const shortDate = (value: string | Date | null, isMobile: boolean) =>
  value
    ? new Date(value).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: isMobile ? "2-digit" : "numeric",
      })
    : null;

const plural = (count: number, noun: string) =>
  `${count.toLocaleString("en-IN")} ${noun}${count === 1 ? "" : "s"}`;

type Bill = Awaited<
  ReturnType<typeof orpc.customerPage.receivables.call>
>["customers"][number]["bills"][number];

/**
 * Finance > Receivable for the retailer and the wholesaler (client
 * 2026-12-23): the customers who owe money, the most first. A row opens the
 * customer's unpaid bills, a bill opens the invoice, and View the customer's
 * page, the one place a due is paid (user 2026-12-24).
 */
export function ReceivableView({ portal }: { portal: CustomerPortal }) {
  const isMobile = useIsMobile();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  /** The customer whose unpaid bills are showing. */
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<Bill | null>(null);
  const debouncedSearch = useDebounce(search.trim(), 300);
  const input = { search: debouncedSearch || undefined };
  const list = useQuery({
    queryKey: [CUSTOMER_QUERY_ROOT, portal, "receivables", input],
    queryFn: () => orpc.customerPage.receivables.call(input),
    placeholderData: (previous) => previous,
  });

  const summary = list.data?.summary;
  const customers = list.data?.customers ?? [];
  const totalPages = Math.max(1, Math.ceil(customers.length / LIST_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = customers.slice(
    (currentPage - 1) * LIST_PAGE_SIZE,
    currentPage * LIST_PAGE_SIZE,
  );
  const columns = 5;

  // Money that is near this total but not in it, only when there is some.
  const notes = summary
    ? [
        { label: "On invoices not delivered yet", value: summary.notDelivered },
        { label: "Due sales entered in the Daybook", value: summary.daybook },
        {
          label: "Paid ahead, or owed back for returns",
          value: summary.credit,
        },
      ].filter((note) => note.value > 0)
    : [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <h1 className="text-xl font-bold tracking-tight">Accounts Receivable</h1>

      <Card className="py-4 sm:py-5">
        <CardContent className="flex flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="text-sm text-muted-foreground">Customers owe you</p>
            {summary ? (
              <>
                <p className="text-3xl font-bold text-orange-600 tabular-nums">
                  {money(summary.due)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {plural(summary.customers, "customer")},{" "}
                  {plural(summary.invoices, "delivered invoice")}
                </p>
              </>
            ) : (
              <Skeleton className="mt-1 h-14 w-44" />
            )}
          </div>
          {notes.length > 0 ? (
            <div className="border-t pt-3 text-sm sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
              <p className="mb-1 font-medium">Not in this total</p>
              <dl className="grid gap-1">
                {notes.map((note) => (
                  <div
                    key={note.label}
                    className="flex items-baseline justify-between gap-6"
                  >
                    <dt className="text-muted-foreground">{note.label}</dt>
                    <dd className="whitespace-nowrap tabular-nums">
                      {money(note.value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="relative w-full sm:max-w-md">
        <Search
          className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label="Search customers"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search by customer, ID or phone"
          className="pl-9"
        />
      </div>

      <section
        aria-label="Customers who owe you"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <Table
          className={
            isMobile ? "table-fixed text-xs [&_td]:px-1 [&_th]:px-1" : undefined
          }
        >
          {isMobile ? (
            <colgroup>
              <col className="w-[28%]" />
              <col className="w-[21%]" />
              <col className="w-[21%]" />
              <col className="w-[19%]" />
              <col className="w-[11%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>ID</TableHead>
              <TableHead>{isMobile ? "Name" : "Customer Name"}</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">
                {isMobile ? <span className="sr-only">Action</span> : "Action"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isLoading ? (
              Array.from({ length: 5 }, (_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={columns}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : list.isError ? (
              <TableRow>
                <TableCell
                  colSpan={columns}
                  className="h-24 text-center text-muted-foreground"
                >
                  Receivable could not be loaded.{" "}
                  <Button
                    variant="link"
                    className="h-auto p-0"
                    onClick={() => list.refetch()}
                  >
                    Try again
                  </Button>
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns}
                  className="h-24 whitespace-normal text-center text-muted-foreground"
                >
                  {debouncedSearch
                    ? "No customer who owes you matches this search."
                    : "No customer owes you money."}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const href = CUSTOMER_PORTALS[portal].detailHref(row.key);
                const open = openKey === row.key;
                const billsId = `bills-${row.key}`;
                const toggle = () => setOpenKey(open ? null : row.key);
                return (
                  <Fragment key={row.key}>
                    <TableRow
                      className={cn("cursor-pointer", open && "border-b-0")}
                      onClick={toggle}
                    >
                      <TableCell
                        className={cn(
                          "text-muted-foreground tabular-nums",
                          isMobile && "truncate",
                        )}
                        title={row.code ?? undefined}
                      >
                        {(isMobile
                          ? row.code?.replace(/^[A-Z]+-/, "")
                          : row.code) ?? "—"}
                      </TableCell>
                      <TableCell
                        className={cn(isMobile && "whitespace-normal")}
                      >
                        <Button
                          type="button"
                          variant="link"
                          aria-expanded={open}
                          aria-controls={open ? billsId : undefined}
                          onClick={(event) => {
                            event.stopPropagation();
                            toggle();
                          }}
                          className={cn(
                            "h-auto max-w-full justify-start gap-1.5 p-0 font-medium text-foreground has-[>svg]:px-0",
                            isMobile && "whitespace-normal text-left text-xs",
                          )}
                        >
                          <span
                            className={isMobile ? "line-clamp-2" : "truncate"}
                          >
                            {row.name}
                          </span>
                          <ChevronDown
                            aria-hidden="true"
                            className={cn(
                              "size-4 shrink-0 text-muted-foreground",
                              isMobile && "hidden",
                              open && "rotate-180",
                            )}
                          />
                        </Button>
                        {isMobile ? null : (
                          <p className="truncate text-muted-foreground text-xs tabular-nums">
                            {row.phone ?? "—"}
                          </p>
                        )}
                      </TableCell>
                      {/* Since when they owe: the oldest unpaid bill. */}
                      <TableCell className="tabular-nums">
                        {shortDate(row.bills[0]?.date ?? null, isMobile)}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-orange-600 tabular-nums">
                        {isMobile ? wholeTaka(row.due) : money(row.due)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          asChild
                          size={isMobile ? "icon" : "sm"}
                          variant={isMobile ? "outline" : "ghost"}
                          className={
                            isMobile
                              ? "size-7"
                              : "h-8 gap-1.5 px-2 text-primary"
                          }
                        >
                          <Link
                            href={href}
                            aria-label={`View ${row.name}`}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <Eye className={isMobile ? "size-3.5" : "size-4"} />
                            {isMobile ? null : "View"}
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                    {open ? (
                      <TableRow className="hover:bg-transparent">
                        <TableCell
                          id={billsId}
                          colSpan={columns}
                          className="px-2 pt-0 pb-3 whitespace-normal"
                        >
                          <UnpaidBills
                            bills={row.bills}
                            isMobile={isMobile}
                            onOpen={setInvoice}
                          />
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })
            )}
          </TableBody>
        </Table>
        <ListFooter
          page={currentPage}
          total={customers.length}
          noun="customer"
          onPageChange={setPage}
        />
      </section>

      <InvoicePreviewDialog
        invoiceId={invoice?.kind === "invoice" ? invoice.id : null}
        posSaleId={invoice?.kind === "pos" ? invoice.id : null}
        onClose={() => setInvoice(null)}
      />
    </div>
  );
}

/** What a customer's due is for: each unpaid bill, the oldest first. */
function UnpaidBills({
  bills,
  isMobile,
  onOpen,
}: {
  bills: Bill[];
  isMobile: boolean;
  onOpen: (bill: Bill) => void;
}) {
  const total = (pick: (bill: Bill) => number) =>
    bills.reduce((sum, bill) => sum + pick(bill), 0);
  const returned = total((bill) => bill.returned);
  const note = "text-muted-foreground text-xs tabular-nums";
  // On a phone the bill is shown after returns, so Bill less Paid is the due.
  const billed = (bill: Bill) => bill.total - (isMobile ? bill.returned : 0);
  const amount = isMobile ? wholeTaka : money;
  return (
    <div className="overflow-hidden rounded-md border bg-muted/40">
      <Table
        className={
          isMobile ? "table-fixed text-xs [&_td]:px-1 [&_th]:px-1" : undefined
        }
      >
        {isMobile ? (
          <colgroup>
            <col className="w-[34%]" />
            <col className="w-[21%]" />
            <col className="w-[15%]" />
            <col className="w-[15%]" />
            <col className="w-[15%]" />
          </colgroup>
        ) : null}
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Unpaid Bill</TableHead>
            <TableHead>{isMobile ? "Date" : "Delivered"}</TableHead>
            <TableHead className="text-right">Bill</TableHead>
            <TableHead className="text-right">Paid</TableHead>
            <TableHead className="text-right">
              {isMobile ? "Due" : "Still Due"}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {bills.map((bill) => (
            <TableRow key={`${bill.kind}-${bill.id}`}>
              <TableCell className="whitespace-normal">
                <Button
                  type="button"
                  variant="link"
                  aria-label={`Open ${bill.number}`}
                  onClick={() => onOpen(bill)}
                  className={cn(
                    "h-auto justify-start p-0 text-left whitespace-normal",
                    isMobile && "text-xs",
                  )}
                >
                  {isMobile ? bill.number.replace(/^INV-/, "") : bill.number}
                </Button>
                {isMobile ? null : <p className={note}>{bill.orderNumber}</p>}
              </TableCell>
              <TableCell className="tabular-nums">
                {shortDate(bill.date, isMobile)}
              </TableCell>
              <TableCell className="text-right whitespace-normal tabular-nums">
                {amount(billed(bill))}
                {!isMobile && bill.returned > 0 ? (
                  <p className={note}>{money(bill.returned)} returned</p>
                ) : null}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {amount(bill.paid)}
              </TableCell>
              <TableCell className="text-right font-medium text-orange-600 tabular-nums">
                {amount(bill.due)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        {bills.length > 1 ? (
          <TableFooter>
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={2}>Total</TableCell>
              <TableCell className="text-right whitespace-normal tabular-nums">
                {amount(total(billed))}
                {!isMobile && returned > 0 ? (
                  <p className={cn(note, "font-normal")}>
                    {money(returned)} returned
                  </p>
                ) : null}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {amount(total((bill) => bill.paid))}
              </TableCell>
              <TableCell className="text-right text-orange-600 tabular-nums">
                {amount(total((bill) => bill.due))}
              </TableCell>
            </TableRow>
          </TableFooter>
        ) : null}
      </Table>
    </div>
  );
}
