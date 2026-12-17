"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BellRing,
  Eye,
  Facebook,
  Globe,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Power,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import {
  InvoicePreviewDialog,
  InvoiceSwitcher,
  openInvoiceRowProps,
} from "@/components/features/invoices/invoice-preview-dialog";
import {
  ButtonRow,
  formatDate,
  Info,
  InfoList,
  type PanelButton,
  PayButton,
  Section,
  whatsappNumber,
} from "@/components/features/suppliers/supplier-detail-view";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { getWarehouseStorefrontUrl } from "@/lib/warehouse-storefront-url";
import { orpc } from "@/utils/orpc";
import { CustomerFormDialog } from "./customer-form-dialog";
import {
  CustomerPayDialog,
  type PayableCustomerPurchase,
} from "./customer-pay-dialog";
import {
  CUSTOMER_PORTALS,
  CUSTOMER_QUERY_ROOT,
  type CustomerPortal,
} from "./customer-portal";
import { BackLink } from "@/components/navigation/back-link";

type CustomerDetailData = Awaited<
  ReturnType<typeof orpc.customerPage.detail.call>
>;
type CustomerInfo = CustomerDetailData["customer"];
type InvoiceLink = CustomerDetailData["purchases"][number]["invoices"][number];
type OpenInvoice = (links: InvoiceLink[]) => void;

const money = (value: number) =>
  `৳ ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const shortDate = (value: string | Date) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });

/**
 * Customer detail for the retailer and the wholesaler, in the client's order
 * (review 2026-12-12): header with area and balance, Customer Information
 * beside Business Summary, Purchase History, Payment History, Location with
 * the contact buttons, then the Action Panel.
 */
export function CustomerDetailView({
  portal,
  customerKey,
}: {
  portal: CustomerPortal;
  customerKey: string;
}) {
  const [editing, setEditing] = useState(false);
  /** The Purchase History row whose payment is being recorded. */
  const [payRowId, setPayRowId] = useState<string | null>(null);
  // The invoices a clicked row opens, and which one is showing.
  const [opened, setOpened] = useState<{
    links: InvoiceLink[];
    index: number;
  } | null>(null);
  const invoice = opened?.links[opened.index] ?? null;
  const openInvoices: OpenInvoice = (links) =>
    links.length > 0 && setOpened({ links, index: 0 });
  const config = CUSTOMER_PORTALS[portal];
  const detail = useQuery({
    queryKey: [CUSTOMER_QUERY_ROOT, portal, "detail", customerKey],
    queryFn: () => orpc.customerPage.detail.call({ key: customerKey }),
    retry: false,
  });

  const back = (
    <Button asChild size="sm" variant="outline" className="w-fit shrink-0">
      <BackLink href={config.listHref}>
        <ArrowLeft className="size-4" />
        Back
      </BackLink>
    </Button>
  );

  if (detail.isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-52 w-full rounded-xl" />
          <Skeleton className="h-52 w-full rounded-xl" />
        </div>
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        {back}
        <p className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          This customer could not be found.
        </p>
      </div>
    );
  }

  const { customer, summary, purchases, payments } = detail.data;
  // Every order or sale with a due takes a payment (client 2026-12-18),
  // online and offline customers alike. The Action Panel opens the oldest.
  const payable: PayableCustomerPurchase[] = purchases
    .filter((row) => !row.cancelled && row.due !== null && row.due > 0)
    .map((row) => ({
      rowId: row.id,
      kind: row.pay.kind,
      id: row.pay.id,
      number: row.number,
      date: row.date,
      due: row.due ?? 0,
    }))
    .sort(
      (a, b) =>
        new Date(a.date ?? 0).getTime() - new Date(b.date ?? 0).getTime(),
    );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="rounded-xl border bg-card shadow-sm">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {back}
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary">
              {customer.name.trim().charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold tracking-tight">
                {customer.name}
              </h1>
              <p className="truncate text-sm text-muted-foreground tabular-nums">
                {customer.code ?? "No customer ID"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!customer.editable}
              title={
                customer.editable
                  ? undefined
                  : "Online customers keep the details from their own account"
              }
              onClick={() => setEditing(true)}
            >
              <Pencil className="size-4" />
              Edit
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled
              title="Deactivating customers is coming soon"
            >
              <Power className="size-4" />
              Deactivate
            </Button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-sm sm:px-5">
          <p className="flex min-w-0 items-center gap-2 text-muted-foreground">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full bg-emerald-500"
            />
            <span className="truncate">{customer.area ?? "No area saved"}</span>
          </p>
          <p className="shrink-0">
            <span className="text-muted-foreground">Balance: </span>
            <span
              className={cn(
                "font-semibold tabular-nums",
                customer.balance < 0 && "text-orange-600",
              )}
            >
              {customer.balance < 0
                ? `- ${money(-customer.balance)}`
                : money(0)}
            </span>
          </p>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Customer Information">
          <InfoList>
            <Info label="Customer" value={customer.name} />
            <Info label="Owner" value={customer.owner} />
            <Info label="Phone" value={customer.phone} />
            <Info label="Area" value={customer.area} />
            <Info label="Join Date" value={formatDate(customer.joinedAt)} />
          </InfoList>
        </Section>
        <Section title="Business Summary">
          <InfoList>
            <Info
              label="Total Orders"
              value={`${summary.totalOrders} ${summary.totalOrders === 1 ? "Order" : "Orders"}`}
            />
            <Info label="Pending" value={String(summary.pending)} />
            <Info label="Cancel" value={String(summary.cancelled)} />
            <Info
              label="Sales"
              value={
                <span className="tabular-nums">{money(summary.sales)}</span>
              }
            />
            <Info
              label="Due"
              value={
                <span
                  className={cn(
                    "tabular-nums",
                    summary.due > 0 && "text-orange-600",
                  )}
                >
                  {money(summary.due)}
                </span>
              }
            />
          </InfoList>
        </Section>
      </div>

      <PurchaseHistory
        purchases={purchases}
        onOpenInvoice={openInvoices}
        payableIds={new Set(payable.map((row) => row.rowId))}
        onPay={setPayRowId}
      />
      <PaymentHistory payments={payments} onOpenInvoice={openInvoices} />
      <Location customer={customer} showStoreLinks={portal === "warehouse"} />
      <ActionPanel
        addPurchaseHref={config.addPurchaseHref}
        onPay={payable[0] ? () => setPayRowId(payable[0].rowId) : undefined}
      />
      <CustomerPayDialog
        customerName={customer.name}
        purchases={payable}
        rowId={payRowId}
        onClose={() => setPayRowId(null)}
        onPaid={() => detail.refetch()}
      />

      {/* The same invoice viewer as Purchase Orders and Sales (Phase 7). */}
      <InvoicePreviewDialog
        invoiceId={invoice?.kind === "invoice" ? invoice.id : null}
        posSaleId={invoice?.kind === "pos" ? invoice.id : null}
        switcher={
          opened ? (
            <InvoiceSwitcher
              numbers={opened.links.map((link) => link.number)}
              index={opened.index}
              onSelect={(index) => setOpened({ ...opened, index })}
            />
          ) : null
        }
        onClose={() => setOpened(null)}
      />

      {customer.editable && customer.posId ? (
        <CustomerFormDialog
          portal={portal}
          open={editing}
          onOpenChange={setEditing}
          customerId={customer.posId}
          initial={{
            name: customer.name,
            phone: customer.phone ?? "",
            address: customer.address ?? "",
          }}
        />
      ) : null}
    </div>
  );
}

function CountAside({ count, unit }: { count: number; unit: string }) {
  return (
    <span className="text-xs text-muted-foreground">
      {count} {count === 1 ? unit : `${unit}s`}
    </span>
  );
}

function EmptyRow({
  columns,
  children,
}: {
  columns: number;
  children: ReactNode;
}) {
  return (
    <TableRow>
      <TableCell
        colSpan={columns}
        className="h-20 whitespace-normal text-center text-muted-foreground"
      >
        {children}
      </TableCell>
    </TableRow>
  );
}

/** Invoice numbers as plain text, never links (client 2026-12-14). */
function invoiceNumbers(links: InvoiceLink[]) {
  return links.map((link) => link.number).join(", ");
}

/**
 * The supplier page's Purchase History, as the client asked on 2026-12-14:
 * Order No | Items | Amount | Due | Action, no Date column, and no links in
 * the row. Only View opens the order; invoices live inside the order.
 */
function PurchaseHistory({
  purchases,
  onOpenInvoice,
  payableIds,
  onPay,
}: {
  purchases: CustomerDetailData["purchases"];
  onOpenInvoice: OpenInvoice;
  payableIds: Set<string>;
  onPay: (rowId: string) => void;
}) {
  const isMobile = useIsMobile();
  return (
    <Section
      title="Purchase History"
      aside={<CountAside count={purchases.length} unit="order" />}
    >
      <Table className={isMobile ? "table-fixed text-xs" : undefined}>
        {isMobile ? (
          <colgroup>
            <col className="w-[38%]" />
            <col className="w-[22%]" />
            <col className="w-[20%]" />
            <col className="w-[20%]" />
          </colgroup>
        ) : null}
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Order No</TableHead>
            {isMobile ? null : (
              <TableHead className="text-right">Items</TableHead>
            )}
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="text-right">Due</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {purchases.length === 0 ? (
            <EmptyRow columns={isMobile ? 4 : 5}>
              No orders from this customer yet.
            </EmptyRow>
          ) : (
            purchases.map((row) => (
              <TableRow
                key={row.id}
                className={cn(row.cancelled && "opacity-60")}
              >
                <TableCell
                  className={cn(
                    "font-medium tabular-nums",
                    isMobile && "truncate",
                  )}
                  title={row.number}
                >
                  {row.number}
                  {row.cancelled ? (
                    <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                      Cancelled
                    </span>
                  ) : null}
                  {isMobile ? (
                    <p className="text-[11px] font-normal text-muted-foreground">
                      {row.items} {row.items === 1 ? "item" : "items"}
                    </p>
                  ) : null}
                </TableCell>
                {isMobile ? null : (
                  <TableCell className="text-right tabular-nums">
                    {row.items}
                  </TableCell>
                )}
                <TableCell className="text-right tabular-nums">
                  {isMobile
                    ? row.amount.toLocaleString("en-IN")
                    : money(row.amount)}
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right tabular-nums",
                    row.due && row.due > 0
                      ? "text-orange-600"
                      : "text-muted-foreground",
                  )}
                  title={row.due === null ? "Not invoiced yet" : undefined}
                >
                  {row.due === null
                    ? "—"
                    : isMobile
                      ? row.due.toLocaleString("en-IN")
                      : money(row.due)}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    {payableIds.has(row.id) ? (
                      <PayButton
                        label={row.number}
                        onClick={() => onPay(row.id)}
                      />
                    ) : null}
                    <ViewAction
                      label={row.number}
                      href={row.href}
                      // A POS sale has no order page: View opens its receipt.
                      onClick={
                        row.href || !row.invoices[0]
                          ? undefined
                          : () => onOpenInvoice([row.invoices[0]])
                      }
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Section>
  );
}

/** The supplier page's View button: a link to the order, or opens a receipt. */
function ViewAction({
  label,
  href,
  onClick,
}: {
  label: string;
  href: string | null;
  onClick?: () => void;
}) {
  const isMobile = useIsMobile();
  const className = cn(
    "h-8 gap-1.5 px-2 text-primary",
    isMobile && "h-7 px-1.5 text-xs",
  );
  const content = (
    <>
      {isMobile ? null : <Eye className="size-4" />}
      View
    </>
  );
  if (href) {
    return (
      <Button asChild size="sm" variant="ghost" className={className}>
        <Link href={href} aria-label={`View ${label}`}>
          {content}
        </Link>
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      variant="ghost"
      className={className}
      aria-label={`View ${label}`}
      disabled={!onClick}
      onClick={onClick}
    >
      {content}
    </Button>
  );
}

function PaymentHistory({
  payments,
  onOpenInvoice,
}: {
  payments: CustomerDetailData["payments"];
  onOpenInvoice: OpenInvoice;
}) {
  const isMobile = useIsMobile();
  const dash = <span className="text-muted-foreground">—</span>;
  return (
    <Section
      title="Payment History"
      // Payments, not rows: one payment shows a row per invoice.
      aside={
        <CountAside
          count={new Set(payments.map((row) => row.paymentId)).size}
          unit="payment"
        />
      }
    >
      <Table className={isMobile ? "table-fixed text-xs" : undefined}>
        {isMobile ? (
          <colgroup>
            <col className="w-[44%]" />
            <col className="w-[24%]" />
            <col className="w-[32%]" />
          </colgroup>
        ) : null}
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {isMobile ? (
              <TableHead>Invoice / Order</TableHead>
            ) : (
              <>
                <TableHead>Invoice No</TableHead>
                <TableHead>Order No</TableHead>
                <TableHead>Date</TableHead>
              </>
            )}
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Reference</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.length === 0 ? (
            <EmptyRow columns={isMobile ? 3 : 5}>
              No payments from this customer yet.
            </EmptyRow>
          ) : (
            payments.map((row) => (
              <TableRow
                key={row.id}
                // Clicking the row opens its invoice; the number is plain
                // text, never a link (client 2026-12-14).
                {...openInvoiceRowProps(
                  row.invoices.length > 0
                    ? () => onOpenInvoice(row.invoices)
                    : null,
                )}
              >
                {isMobile ? (
                  <TableCell className="truncate tabular-nums">
                    {row.invoices.length > 0 ? (
                      <p className="truncate">{invoiceNumbers(row.invoices)}</p>
                    ) : (
                      <p className="text-muted-foreground">No invoice</p>
                    )}
                    <p className="truncate text-[11px] text-muted-foreground">
                      {row.orderNumber ?? "—"} · {shortDate(row.date)}
                    </p>
                  </TableCell>
                ) : (
                  <>
                    <TableCell className="max-w-64 whitespace-normal">
                      {row.invoices.length > 0
                        ? invoiceNumbers(row.invoices)
                        : dash}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {row.orderNumber ?? dash}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {shortDate(row.date)}
                    </TableCell>
                  </>
                )}
                <TableCell className="text-right font-medium tabular-nums">
                  {isMobile
                    ? row.amount.toLocaleString("en-IN")
                    : money(row.amount)}
                </TableCell>
                <TableCell
                  className={cn("tabular-nums", isMobile && "truncate")}
                  title={row.reference ?? undefined}
                >
                  {row.reference ?? dash}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Section>
  );
}

/**
 * Contact buttons, then the address with Open In Map (client mock). Website
 * and Facebook only on the wholesaler's page, where the customer is a retailer
 * or wholesaler with a store: a retailer's customers are consumers (client
 * 2026-12-14).
 */
function Location({
  customer,
  showStoreLinks,
}: {
  customer: CustomerInfo;
  showStoreLinks: boolean;
}) {
  const phone = customer.phone?.trim();
  const address = customer.address?.trim();
  const mapUrl = address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
    : null;
  const contactButtons: PanelButton[] = [
    {
      label: "Call",
      icon: <Phone />,
      href: phone ? `tel:${phone}` : undefined,
      disabledReason: "No phone saved for this customer",
    },
    {
      label: "WhatsApp",
      icon: <MessageCircle />,
      href: phone ? `https://wa.me/${whatsappNumber(phone)}` : undefined,
      external: true,
      disabledReason: "No phone saved for this customer",
    },
  ];
  const storeButtons: PanelButton[] = [
    {
      label: "Website",
      icon: <Globe />,
      href: customer.storeSlug
        ? getWarehouseStorefrontUrl(customer.storeSlug)
        : undefined,
      external: true,
      disabledReason: "No website for this customer",
    },
    {
      label: "Facebook",
      icon: <Facebook />,
      disabledReason: "No Facebook page saved for this customer",
    },
  ];
  return (
    <Section title="Location">
      <ButtonRow
        buttons={
          showStoreLinks ? [...contactButtons, ...storeButtons] : contactButtons
        }
      />
      <div className="flex flex-col gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <p className="min-w-0 text-sm">
          <span className="text-muted-foreground">Address: </span>
          <span
            className={cn(
              "font-medium",
              !address && "font-normal text-muted-foreground",
            )}
          >
            {address || "No address saved"}
          </span>
        </p>
        {mapUrl ? (
          <Button asChild size="sm" variant="outline" className="w-fit">
            <a href={mapUrl} target="_blank" rel="noreferrer">
              <MapPin className="size-4" />
              Open In Map
            </a>
          </Button>
        ) : (
          <Button size="sm" variant="outline" className="w-fit" disabled>
            <MapPin className="size-4" />
            Open In Map
          </Button>
        )}
      </div>
    </Section>
  );
}

/** Record Payment, Add Purchase and Send Reminder (client 2026-12-12). */
function ActionPanel({
  addPurchaseHref,
  onPay,
}: {
  addPurchaseHref: string;
  /** Opens Payment on the oldest due purchase; missing when nothing is due. */
  onPay?: () => void;
}) {
  return (
    <Section title="Action Panel">
      <ButtonRow
        buttons={[
          {
            label: "Record Payment",
            icon: <Wallet />,
            onClick: onPay,
            disabledReason: "Nothing is due from this customer",
          },
          {
            label: "Add Purchase",
            icon: <ShoppingCart />,
            href: addPurchaseHref,
          },
          {
            label: "Send Reminder",
            icon: <BellRing />,
            disabledReason: "Reminders are coming soon",
          },
        ]}
      />
    </Section>
  );
}
