"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BellRing,
  Eye,
  Facebook,
  Globe,
  MapPin,
  MessageCircle,
  Phone,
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
import { Badge } from "@/components/ui/badge";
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
import type { orpc } from "@/utils/orpc";
import { type PayablePurchase, SupplierPayDialog } from "./supplier-pay-dialog";
import { SUPPLIER_PORTALS, type SupplierPortal } from "./supplier-portal";
import { BackLink } from "@/components/navigation/back-link";

const money = (value: number) => `৳ ${value.toLocaleString("en-IN")}`;

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return null;
  return new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Bangladeshi numbers to WhatsApp's international form (8801…). */
export function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("880")) return digits;
  if (digits.startsWith("0")) return `88${digits}`;
  return digits;
}

export type SupplierDetailData = Awaited<
  ReturnType<typeof orpc.shopOwner.getSupplierPageDetail.call>
>;
export type SupplierDetailSupplier = SupplierDetailData["supplier"];

/**
 * Supplier detail for the retailer's Suppliers and Connected Suppliers, in the
 * client's order (review 2026-12-12): header with balance, Basic and Business
 * Information side by side, Purchase History, Payment History, Location,
 * contact buttons, then the action panel (Payment, Purchase, Reminder).
 */
export function SupplierDetailView({
  kind,
  id,
  backHref,
  actions,
  portal = "shop",
}: {
  portal?: SupplierPortal;
  kind: "manual" | "connected";
  id: string;
  backHref: string;
  /** Header buttons, e.g. Edit and Activate/Deactivate. */
  actions?: (supplier: SupplierDetailSupplier) => ReactNode;
}) {
  const queryClient = useQueryClient();
  const [payPurchaseId, setPayPurchaseId] = useState<number | null>(null);
  const detail = useQuery({
    queryKey: [
      SUPPLIER_PORTALS[portal].queryRoot,
      "supplierPage",
      "detail",
      kind,
      id,
    ],
    queryFn: () => SUPPLIER_PORTALS[portal].detail(kind, id),
    retry: false,
  });

  const back = (
    <Button asChild size="sm" variant="outline" className="w-fit shrink-0">
      <BackLink href={backHref}>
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
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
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
          This supplier could not be found.
        </p>
      </div>
    );
  }

  const { supplier, purchases, payments } = detail.data;
  // Manual suppliers are paid per purchase, oldest due first (client
  // 2026-12-12). Connected suppliers are paid through their orders instead.
  const payable: PayablePurchase[] =
    supplier.kind === "manual"
      ? purchases
          .filter((row) => row.due > 0 && row.status !== "Cancelled")
          .map((row) => ({
            id: row.id,
            number: row.number,
            date: row.date,
            due: row.due,
          }))
          .sort(
            (a, b) =>
              new Date(a.date ?? 0).getTime() - new Date(b.date ?? 0).getTime(),
          )
      : [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="rounded-xl border bg-card shadow-sm">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {back}
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary">
              {supplier.name.trim().charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold tracking-tight">
                {supplier.name}
              </h1>
              <p className="truncate text-sm text-muted-foreground tabular-nums">
                {supplier.code ?? "No supplier ID"}
              </p>
            </div>
          </div>
          {actions ? (
            <div className="flex flex-wrap gap-2">{actions(supplier)}</div>
          ) : null}
        </div>
        <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-sm sm:px-5">
          <p className="flex min-w-0 items-center gap-2 text-muted-foreground">
            <span
              aria-hidden
              className={cn(
                "size-2 shrink-0 rounded-full",
                supplier.status === "active" ? "bg-emerald-500" : "bg-zinc-400",
              )}
            />
            <span className="truncate">
              {supplier.category ? `${supplier.category} Supplier` : "Supplier"}
            </span>
          </p>
          <p className="shrink-0">
            <span className="text-muted-foreground">Balance: </span>
            <span
              className={cn(
                "font-semibold tabular-nums",
                supplier.payable > 0 && "text-orange-600",
              )}
            >
              {money(supplier.payable)}
            </span>
          </p>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Basic Information">
          <InfoList>
            <Info label="Supplier Name" value={supplier.name} />
            <Info label="Supplier ID" value={supplier.code} />
            <Info label="Phone" value={supplier.phone} />
            <Info label="Email" value={supplier.email} />
          </InfoList>
        </Section>
        <Section title="Business Information">
          <InfoList>
            <Info label="Category" value={supplier.category} />
            <Info
              label="Status"
              value={<StatusBadge status={supplier.status} />}
            />
            <Info label="Joined Date" value={formatDate(supplier.joinedAt)} />
            <Info label="Address" value={supplier.location} />
          </InfoList>
        </Section>
      </div>

      <PurchaseHistory
        purchases={purchases}
        payableIds={new Set(payable.map((row) => row.id))}
        onPay={setPayPurchaseId}
      />
      <PaymentHistory payments={payments} />
      <LocationCard supplier={supplier} />
      <ContactButtons supplier={supplier} />
      <ActionPanel
        supplier={supplier}
        portal={portal}
        onPay={payable[0] ? () => setPayPurchaseId(payable[0].id) : undefined}
      />
      <SupplierPayDialog
        supplierName={supplier.name}
        purchases={payable}
        purchaseId={payPurchaseId}
        onClose={() => setPayPurchaseId(null)}
        onPaid={() =>
          queryClient.invalidateQueries({
            queryKey: [SUPPLIER_PORTALS[portal].queryRoot, "supplierPage"],
          })
        }
      />
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const active = status === "active";
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[11px]",
        active
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-zinc-200 bg-zinc-50 text-zinc-600",
      )}
    >
      {active ? "Active" : "Inactive"}
    </Badge>
  );
}

export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <header className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2.5 sm:px-5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function InfoList({ children }: { children: ReactNode }) {
  return <dl className="divide-y">{children}</dl>;
}

/** One "Label : value" row, as in the client's layout. */
export function Info({ label, value }: { label: string; value: ReactNode }) {
  const empty = value === null || value === undefined || value === "";
  return (
    <div className="grid grid-cols-[7.5rem_1fr] items-center gap-3 px-4 py-2.5 sm:grid-cols-[9rem_1fr] sm:px-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "min-w-0 break-words text-sm font-medium",
          empty && "font-normal text-muted-foreground",
        )}
      >
        {empty ? "—" : value}
      </dd>
    </div>
  );
}

function PurchaseHistory({
  purchases,
  payableIds,
  onPay,
}: {
  purchases: SupplierDetailData["purchases"];
  /** Purchases that can be paid from here (manual, with a due). */
  payableIds: Set<number>;
  onPay: (purchaseId: number) => void;
}) {
  const isMobile = useIsMobile();
  return (
    <Section
      title="Purchase History"
      aside={
        <span className="text-xs text-muted-foreground">
          {purchases.length} {purchases.length === 1 ? "order" : "orders"}
        </span>
      }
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
            <TableRow>
              <TableCell
                colSpan={isMobile ? 4 : 5}
                className="h-20 whitespace-normal text-center text-muted-foreground"
              >
                Nothing bought from this supplier yet.
              </TableCell>
            </TableRow>
          ) : (
            purchases.map((row) => (
              <TableRow key={row.id}>
                <TableCell
                  className={cn(
                    "font-medium tabular-nums",
                    isMobile && "truncate",
                  )}
                  title={row.number}
                >
                  {/* Plain text: only View opens the order (client 2026-12-14). */}
                  {row.number}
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
                    row.due > 0 ? "text-orange-600" : "text-muted-foreground",
                  )}
                >
                  {isMobile ? row.due.toLocaleString("en-IN") : money(row.due)}
                </TableCell>
                <TableCell className="text-right">
                  {/* Stacked on a phone, where the column is narrow. */}
                  <div
                    className={cn(
                      "flex justify-end gap-1",
                      isMobile && "flex-col items-end",
                    )}
                  >
                    {payableIds.has(row.id) ? (
                      <PayButton
                        label={row.number}
                        onClick={() => onPay(row.id)}
                      />
                    ) : null}
                    <ViewLink href={row.href} label={row.number} />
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

function PayButton({ label, onClick }: { label: string; onClick: () => void }) {
  const isMobile = useIsMobile();
  return (
    <Button
      size="sm"
      variant="outline"
      className={cn("h-8 gap-1.5 px-2", isMobile && "h-7 px-2 text-xs")}
      aria-label={`Pay ${label}`}
      onClick={onClick}
    >
      {isMobile ? null : <Wallet className="size-4" />}
      Pay
    </Button>
  );
}

function ViewLink({ href, label }: { href: string; label: string }) {
  const isMobile = useIsMobile();
  return (
    <Button
      asChild
      size="sm"
      variant="ghost"
      className={cn(
        "h-8 gap-1.5 px-2 text-primary",
        isMobile && "h-7 px-1.5 text-xs",
      )}
    >
      <Link href={href} aria-label={`View ${label}`}>
        {isMobile ? null : <Eye className="size-4" />}
        View
      </Link>
    </Button>
  );
}

function PaymentHistory({
  payments,
}: {
  payments: SupplierDetailData["payments"];
}) {
  const isMobile = useIsMobile();
  // Clicking a row opens its bill or invoice with Image, Print and PDF; the
  // number itself is plain text, never a link (client 2026-12-14).
  const [opened, setOpened] = useState<{
    documents: PaymentDocument[];
    index: number;
  } | null>(null);
  const current = opened?.documents[opened.index] ?? null;
  const dash = <span className="text-muted-foreground">—</span>;
  // Payments, not rows: one payment shows a row per invoice.
  const paymentCount = new Set(payments.map((row) => row.paymentId)).size;
  const invoiceCell = (row: (typeof payments)[number]) =>
    row.documents.length > 0
      ? row.documents.map((document) => document.number).join(", ")
      : (row.invoiceNumber ?? null);
  const rowProps = (row: (typeof payments)[number]) =>
    openInvoiceRowProps(
      row.documents.length > 0
        ? () => setOpened({ documents: row.documents, index: 0 })
        : null,
    );
  return (
    <Section
      title="Payment History"
      aside={
        <span className="text-xs text-muted-foreground">
          {paymentCount} {paymentCount === 1 ? "payment" : "payments"}
        </span>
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
                <TableHead>Method</TableHead>
              </>
            )}
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Reference</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={isMobile ? 3 : 5}
                className="h-20 whitespace-normal text-center text-muted-foreground"
              >
                No payments recorded for this supplier yet.
              </TableCell>
            </TableRow>
          ) : (
            payments.map((row) => (
              <TableRow key={row.id} {...rowProps(row)}>
                {isMobile ? (
                  <TableCell className="truncate tabular-nums">
                    <p
                      className="truncate"
                      title={row.invoiceNumber ?? undefined}
                    >
                      {invoiceCell(row) ?? "No invoice"}
                    </p>
                    <p
                      className="truncate text-[11px] text-muted-foreground"
                      title={row.orderNumber ?? undefined}
                    >
                      {row.orderNumber ?? "—"} · {row.method}
                    </p>
                  </TableCell>
                ) : (
                  <>
                    <TableCell className="tabular-nums">
                      {invoiceCell(row) ?? dash}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {row.orderNumber ?? dash}
                    </TableCell>
                    <TableCell>{row.method}</TableCell>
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
      <InvoicePreviewDialog
        invoiceId={current?.kind === "invoice" ? current.invoiceId : null}
        manualPurchaseId={
          current?.kind === "purchase" ? current.purchaseId : null
        }
        // A payment over several invoices: switch between them here.
        switcher={
          opened ? (
            <InvoiceSwitcher
              numbers={opened.documents.map((document) => document.number)}
              index={opened.index}
              onSelect={(index) => setOpened({ ...opened, index })}
            />
          ) : null
        }
        onClose={() => setOpened(null)}
      />
    </Section>
  );
}

type PaymentDocument =
  SupplierDetailData["payments"][number]["documents"][number];

function mapUrl(supplier: SupplierDetailSupplier) {
  if (supplier.coordinates) {
    const { lat, lng } = supplier.coordinates;
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  const address = supplier.location?.trim();
  return address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
    : null;
}

function LocationCard({ supplier }: { supplier: SupplierDetailSupplier }) {
  const url = mapUrl(supplier);
  return (
    <Section title="Location">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <p className="min-w-0 text-sm">
          <span className="text-muted-foreground">Address: </span>
          <span
            className={cn(
              "font-medium",
              !supplier.location && "font-normal text-muted-foreground",
            )}
          >
            {supplier.location || "No address saved"}
          </span>
        </p>
        {url ? (
          <Button asChild size="sm" variant="outline" className="w-fit">
            <a href={url} target="_blank" rel="noreferrer">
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

export type PanelButton = {
  label: string;
  icon: ReactNode;
  href?: string;
  onClick?: () => void;
  external?: boolean;
  disabledReason?: string;
};

export function ButtonRow({ buttons }: { buttons: PanelButton[] }) {
  // Three across is tight on a phone, so the icon sits above the label there.
  const stacked =
    buttons.length === 3
      ? "h-auto flex-col gap-1 py-2 text-xs sm:h-9 sm:flex-row sm:gap-2 sm:py-0 sm:text-sm"
      : undefined;
  return (
    <div
      className={cn(
        "grid gap-2 p-4 sm:p-5",
        buttons.length === 4
          ? "grid-cols-2 sm:grid-cols-4"
          : buttons.length === 2
            ? "grid-cols-2"
            : "grid-cols-3",
      )}
    >
      {buttons.map((button) =>
        button.href ? (
          <Button
            key={button.label}
            asChild
            variant="outline"
            className={stacked}
          >
            {button.external ? (
              <a href={button.href} target="_blank" rel="noreferrer">
                {button.icon}
                {button.label}
              </a>
            ) : (
              <Link href={button.href}>
                {button.icon}
                {button.label}
              </Link>
            )}
          </Button>
        ) : (
          <Button
            key={button.label}
            variant="outline"
            className={stacked}
            onClick={button.onClick}
            disabled={!button.onClick}
            title={button.onClick ? undefined : button.disabledReason}
          >
            {button.icon}
            {button.label}
          </Button>
        ),
      )}
    </div>
  );
}

/** Call, WhatsApp, website and Facebook, under Location (client 2026-12-12). */
function ContactButtons({ supplier }: { supplier: SupplierDetailSupplier }) {
  const phone = supplier.phone?.trim();
  return (
    <section className="rounded-xl border bg-card shadow-sm">
      <ButtonRow
        buttons={[
          {
            label: "Call",
            icon: <Phone />,
            href: phone ? `tel:${phone}` : undefined,
            disabledReason: "No phone saved for this supplier",
          },
          {
            label: "WhatsApp",
            icon: <MessageCircle />,
            href: phone ? `https://wa.me/${whatsappNumber(phone)}` : undefined,
            external: true,
            disabledReason: "No phone saved for this supplier",
          },
          {
            label: "Website",
            icon: <Globe />,
            href: supplier.storeSlug
              ? getWarehouseStorefrontUrl(supplier.storeSlug)
              : undefined,
            external: true,
            disabledReason: "No website saved for this supplier",
          },
          {
            label: "Facebook",
            icon: <Facebook />,
            disabledReason: "No Facebook page saved for this supplier",
          },
        ]}
      />
    </section>
  );
}

/** Payment, Purchase and Reminder (client 2026-12-12). */
function ActionPanel({
  supplier,
  portal,
  onPay,
}: {
  supplier: SupplierDetailSupplier;
  portal: SupplierPortal;
  /** Opens Pay on the oldest due purchase; missing when nothing is due. */
  onPay?: () => void;
}) {
  const manual = supplier.kind === "manual";
  const api = SUPPLIER_PORTALS[portal];
  const store = supplier.storeSlug
    ? getWarehouseStorefrontUrl(supplier.storeSlug)
    : undefined;
  return (
    <Section title="Action Panel">
      <ButtonRow
        buttons={[
          {
            label: "Payment",
            icon: <Wallet />,
            onClick: onPay,
            disabledReason: manual
              ? "No purchase from this supplier has a due to pay"
              : "Pay this supplier from its purchase orders",
          },
          {
            label: "Purchase",
            icon: <ShoppingCart />,
            href: manual ? api.purchaseHref(supplier.key) : store,
            disabledReason: "This supplier has no store to order from",
          },
          {
            label: "Reminder",
            icon: <BellRing />,
            disabledReason: "Reminders are coming soon",
          },
        ]}
      />
    </Section>
  );
}
