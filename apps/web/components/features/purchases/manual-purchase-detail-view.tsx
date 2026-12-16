"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CreditCard,
  FileText,
  ImageIcon,
  PackageCheck,
  Phone,
  RotateCcw,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { SupplierPayDialog } from "@/components/features/suppliers/supplier-pay-dialog";
import { SUPPLIER_PORTALS } from "@/components/features/suppliers/supplier-portal";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { orpc } from "@/utils/orpc";
import {
  ACTION_BUTTON,
  Amount,
  Field,
  Panel,
  PurchaseOrderDetailSkeleton,
  SUMMARY_GRID,
} from "./purchase-order-detail-view";
import { BackLink } from "@/components/navigation/back-link";

export type ManualPurchasePortal = "shop" | "warehouse";

type ManualDetail = Awaited<
  ReturnType<typeof orpc.purchase.getManualDetail.call>
>;
type RefundAction = "approve" | "complete" | "process" | "request" | "verify";

/** Back goes to the supplier the purchase was made from. */
const SUPPLIER_DETAIL_BASE: Record<ManualPurchasePortal, string> = {
  shop: "/dashboard/suppliers",
  warehouse: "/warehouse/dashboard/suppliers",
};

const money = (value: number) =>
  `৳${(Math.round(value * 100) / 100).toLocaleString("en-IN")}`;
const num = (value: unknown) => Number(value ?? 0) || 0;
const label = (value: string) =>
  value.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());

function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * One manual purchase, laid out like Purchase Order Details (client review
 * 2026-12-14): Purchase Information, Product Details with the totals and the
 * note, Proof beside the Payment Summary, actions, then Payment History (with
 * refunds once the purchase is cancelled). Pay opens the supplier Bill form.
 */
export function ManualPurchaseDetailView({
  portal,
  purchaseId,
}: {
  portal: ManualPurchasePortal;
  purchaseId: number;
}) {
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState(false);
  const detail = useQuery(
    orpc.purchase.getManualDetail.queryOptions({
      enabled: Number.isInteger(purchaseId) && purchaseId > 0,
      input: { purchaseId },
    }),
  );

  const refresh = async () => {
    await Promise.all([
      detail.refetch(),
      queryClient.invalidateQueries({
        queryKey: orpc.finance.getPaymentAccounts.key(),
      }),
      // The supplier's pages and the shop's purchase reports.
      queryClient.invalidateQueries({
        queryKey: [SUPPLIER_PORTALS[portal].queryRoot, "supplierPage"],
      }),
      queryClient.invalidateQueries({ queryKey: [["shopOwner"]] }),
    ]);
  };

  const confirmDraft = useMutation({
    mutationFn: () => orpc.purchase.confirmSavedManual.call({ purchaseId }),
    onSuccess: async () => {
      toast.success("Purchase confirmed and stock added");
      await refresh();
    },
    onError: (error) => toast.error(error.message),
  });
  const cancelPurchase = useMutation({
    mutationFn: () =>
      orpc.purchase.cancelManual.call({
        purchaseId,
        reason: "Cancelled from manual purchase details",
      }),
    onSuccess: async () => {
      toast.success("Purchase cancelled and connected records reversed");
      await refresh();
    },
    onError: (error) => toast.error(error.message),
  });

  if (detail.isLoading) return <PurchaseOrderDetailSkeleton />;

  const backHref = detail.data
    ? `${SUPPLIER_DETAIL_BASE[portal]}/${detail.data.purchase.supplierId}`
    : SUPPLIER_DETAIL_BASE[portal];

  if (!detail.data || detail.isError) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-sm flex-col items-center justify-center text-center">
        <h1 className="text-base font-semibold">Purchase not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This purchase does not exist or is not on your account.
        </p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link href={backHref}>Back to suppliers</Link>
        </Button>
      </div>
    );
  }

  const { purchase, paymentHistory } = detail.data;
  const supplierPhone = purchase.supplier?.phone?.trim() || null;
  const cancelled = purchase.status === "cancelled";
  const due = num(purchase.dueAmount);
  const returned = paymentHistory.reduce(
    (sum, row) => sum + num(row.refundedAmount),
    0,
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <BackLink href={backHref}>
            <ArrowLeft className="size-4" />
            Back
          </BackLink>
        </Button>
        <h1 className="min-w-0 truncate text-base font-semibold sm:text-lg">
          Purchase #{purchase.purchaseNumber}
        </h1>
      </header>

      <Panel title="Purchase Information">
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          <Field label="Purchase Number" mono>
            {purchase.purchaseNumber}
          </Field>
          <Field label="Bill Reference" mono>
            {purchase.supplierInvoiceNo || "—"}
          </Field>
          <Field label="Supplier">
            {purchase.supplier?.name ?? "—"}
            {supplierPhone ? (
              <span className="text-muted-foreground"> ({supplierPhone})</span>
            ) : null}
          </Field>
          <Field label="Source">Manual Purchase</Field>
          <Field label="Purchase Date">
            {purchase.purchaseDate
              ? formatDate(purchase.purchaseDate)
              : formatDateTime(purchase.receivedAt ?? purchase.createdAt)}
          </Field>
          <Field label="Payment Account">
            {purchase.paymentAccount?.name ??
              (purchase.paymentMethod ? label(purchase.paymentMethod) : "—")}
          </Field>
          <Field label="Location / Ref">
            {purchase.locationReference || "—"}
          </Field>
          <Field label="Status">
            <span className={cn(cancelled && "text-red-700")}>
              {label(purchase.status)}
            </span>
            <span className="text-muted-foreground">
              {" · "}
              {label(purchase.paymentStatus)}
            </span>
          </Field>
        </dl>
      </Panel>

      <ProductDetails purchase={purchase} />

      {/* Proof level with the Payment Summary, as on Purchase Orders. */}
      <div className={cn("grid gap-4", SUMMARY_GRID)}>
        <Panel title="Proof">
          {purchase.attachmentUrl ? (
            <a
              href={purchase.attachmentUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted/40"
            >
              {/\.pdf($|\?)/i.test(purchase.attachmentUrl) ? (
                <FileText className="size-4 shrink-0 text-red-600" />
              ) : (
                <ImageIcon className="size-4 shrink-0 text-sky-600" />
              )}
              <span className="min-w-0 truncate">
                {purchase.attachmentName || "Supplier bill"}
              </span>
            </a>
          ) : (
            <p className="text-sm text-muted-foreground">No files attached.</p>
          )}
        </Panel>
        <Panel title="Payment Summary">
          <dl className="space-y-1 text-sm">
            <Amount label="Total Value" value={num(purchase.total)} />
            <Amount label="Paid Amount" value={num(purchase.paidAmount)} />
            <Amount label="Due Amount" value={due} emphasis={due > 0} />
            <Amount label="Return Amount" value={returned} total />
          </dl>
        </Panel>
      </div>

      {/* One row, short labels, as on Purchase Orders. */}
      <section aria-label="Actions" className="flex gap-2 [&>*]:min-w-0">
        {purchase.attachmentUrl ? (
          <Button asChild variant="outline" className={ACTION_BUTTON}>
            <a href={purchase.attachmentUrl} target="_blank" rel="noreferrer">
              <FileText className="size-4" />
              Invoice
            </a>
          </Button>
        ) : (
          <Button
            variant="outline"
            className={ACTION_BUTTON}
            disabled
            title="No bill attached to this purchase"
          >
            <FileText className="size-4" />
            Invoice
          </Button>
        )}
        {!cancelled && due > 0 ? (
          <Button className={ACTION_BUTTON} onClick={() => setPaying(true)}>
            <CreditCard className="size-4" />
            Pay
          </Button>
        ) : null}
        {purchase.status === "draft" &&
        purchase.verificationStatus === "verified" ? (
          <Button
            variant="outline"
            className={ACTION_BUTTON}
            disabled={confirmDraft.isPending}
            onClick={() => confirmDraft.mutate()}
          >
            <PackageCheck className="size-4" />
            Add Stock
          </Button>
        ) : null}
        {!cancelled ? (
          <Button
            variant="outline"
            className={cn(ACTION_BUTTON, "text-red-700 hover:text-red-800")}
            disabled={cancelPurchase.isPending}
            onClick={() => {
              if (
                window.confirm(
                  `Cancel ${purchase.purchaseNumber}? Its stock, payments and accounting are reversed.`,
                )
              )
                cancelPurchase.mutate();
            }}
          >
            <XCircle className="size-4" />
            Cancel
          </Button>
        ) : null}
        {supplierPhone ? (
          <Button asChild variant="outline" className={ACTION_BUTTON}>
            <a href={`tel:${supplierPhone}`}>
              <Phone className="size-4" />
              Call
            </a>
          </Button>
        ) : null}
      </section>

      <PaymentHistory
        detail={detail.data}
        cancelled={cancelled}
        onChanged={refresh}
      />

      <SupplierPayDialog
        supplierKind="manual"
        supplierName={purchase.supplier?.name ?? "supplier"}
        purchases={[
          {
            id: purchase.id,
            number: purchase.purchaseNumber,
            date: purchase.purchaseDate ?? purchase.createdAt,
            due,
          },
        ]}
        purchaseId={paying ? purchase.id : null}
        onClose={() => setPaying(false)}
        onPaid={() => void refresh()}
      />
    </div>
  );
}

function ProductDetails({ purchase }: { purchase: ManualDetail["purchase"] }) {
  const isMobile = useIsMobile();
  const subtotal = num(purchase.subtotal);
  const discount = num(purchase.discount);
  const vat = num(purchase.vatAmount);
  const transport = num(purchase.transportCost);
  return (
    <Panel title="Product Details" flush>
      <Table className={isMobile ? "table-fixed text-xs" : undefined}>
        {isMobile ? (
          <colgroup>
            <col className="w-[52%]" />
            <col className="w-[20%]" />
            <col className="w-[28%]" />
          </colgroup>
        ) : null}
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            {isMobile ? null : <TableHead>Product ID</TableHead>}
            <TableHead>Product</TableHead>
            <TableHead>Variant</TableHead>
            {isMobile ? null : (
              <TableHead className="text-right">Qty</TableHead>
            )}
            <TableHead className="text-right">Rate</TableHead>
            {isMobile ? null : (
              <TableHead className="text-right">Value</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {purchase.items.map((item) => {
            const qty = num(item.quantity);
            const rate = num(item.unitCost);
            const quantity = `${qty.toLocaleString("en-IN")}${
              // A count needs no unit; kg, litre and the like keep theirs.
              item.quantityUnit &&
              !["pcs", "piece", "unit"].includes(item.quantityUnit)
                ? ` ${item.quantityUnit}`
                : ""
            }`;
            // The 13-digit Product ID (Product ID + size + Type), never the
            // old SKU (client 2026-12-14).
            const productId = item.productCode || "—";
            const size = item.variantSize || item.sizeLabel;
            const variant =
              [size, item.saleType].filter(Boolean).join(" · ") || "—";
            if (isMobile) {
              return (
                <TableRow key={item.id}>
                  <TableCell className="whitespace-normal align-top">
                    <span className="block font-medium">
                      {item.productName}
                    </span>
                    <span className="block tabular-nums text-muted-foreground">
                      {productId}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal align-top">
                    {variant}
                  </TableCell>
                  <TableCell className="whitespace-normal text-right align-top tabular-nums">
                    <span className="block">{money(rate)}</span>
                    <span className="block text-muted-foreground">
                      × {quantity}
                    </span>
                  </TableCell>
                </TableRow>
              );
            }
            return (
              <TableRow key={item.id}>
                <TableCell className="tabular-nums text-muted-foreground">
                  {productId}
                </TableCell>
                <TableCell className="font-medium">
                  {item.productName}
                </TableCell>
                <TableCell>{variant}</TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {quantity}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {money(rate)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {money(num(item.totalCost))}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {/* Note beside Subtotal → Grand Total; below md it follows them. */}
      <div className={cn("grid border-t", SUMMARY_GRID)}>
        <dl className="space-y-1 px-4 py-3 text-sm">
          <Amount label="Subtotal" value={subtotal} />
          <Amount label="Discount" value={-discount} />
          <Amount label="VAT" value={vat} />
          <Amount label="Delivery Charge" value={transport} />
          <Amount label="Grand Total" value={num(purchase.total)} total />
        </dl>
        <div className="min-w-0 space-y-2 px-4 py-3 text-sm max-md:border-t md:order-first md:border-r">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Note
          </h2>
          <p
            className={cn(
              "whitespace-pre-wrap",
              !purchase.note && "text-muted-foreground",
            )}
          >
            {purchase.note || "No note on this purchase."}
          </p>
        </div>
      </div>
    </Panel>
  );
}

/**
 * Payments made on this purchase. Once the purchase is cancelled, each paid
 * amount can be walked through the refund steps; the last step needs the
 * account the money goes back into.
 */
function PaymentHistory({
  detail,
  cancelled,
  onChanged,
}: {
  detail: ManualDetail;
  cancelled: boolean;
  onChanged: () => Promise<void>;
}) {
  const isMobile = useIsMobile();
  const [refundAccountId, setRefundAccountId] = useState("");
  const accounts = useQuery({
    ...orpc.finance.getPaymentAccounts.queryOptions({ input: {} }),
    enabled: cancelled,
  });
  const refund = useMutation({
    mutationFn: (input: {
      action: RefundAction;
      amount?: number;
      paymentId: number;
    }) =>
      orpc.purchase.advanceManualRefund.call({
        ...input,
        idempotencyKey:
          input.action === "complete"
            ? `manual-refund-${crypto.randomUUID()}`
            : undefined,
        paymentAccountId:
          input.action === "complete" ? Number(refundAccountId) : undefined,
        reason:
          input.action === "request"
            ? "Refund requested from purchase details"
            : undefined,
      }),
    onSuccess: async (result) => {
      toast.success(`Refund stage: ${label(result.status)}`);
      await onChanged();
    },
    onError: (error) => toast.error(error.message),
  });

  const { paymentHistory, purchaseHistory } = detail;
  const nextRefundAction = (paymentId: number): RefundAction => {
    const prefix = `manual-payment:${paymentId}:`;
    const has = (type: string) =>
      purchaseHistory.some(
        (event) => event.idempotencyKey === `${prefix}${type}`,
      );
    if (!has("refund_requested")) return "request";
    if (!has("refund_verified")) return "verify";
    if (!has("refund_approved")) return "approve";
    if (!has("refund_processed")) return "process";
    return "complete";
  };
  const refundable = (row: (typeof paymentHistory)[number]) =>
    cancelled && row.entryType === "payment"
      ? Math.max(0, num(row.amount) - num(row.refundedAmount))
      : 0;
  const anyRefundable = paymentHistory.some((row) => refundable(row) > 0);

  return (
    <Panel title="Payment History" flush>
      {anyRefundable ? (
        <div className="flex flex-col gap-2 border-b px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground">
            This purchase is cancelled. Refund what was paid, step by step.
          </p>
          <Select value={refundAccountId} onValueChange={setRefundAccountId}>
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue placeholder="Refund into account" />
            </SelectTrigger>
            <SelectContent>
              {(accounts.data?.paymentAccounts ?? []).map((account) => (
                <SelectItem key={account.id} value={account.id}>
                  {account.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {paymentHistory.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          No payments on this purchase yet.
        </p>
      ) : (
        <Table className={isMobile ? "text-xs" : undefined}>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>Date</TableHead>
              {isMobile ? null : <TableHead>Method</TableHead>}
              {isMobile ? null : <TableHead>Reference</TableHead>}
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              {anyRefundable ? (
                <TableHead>
                  <span className="sr-only">Refund</span>
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paymentHistory.map((row) => {
              const left = refundable(row);
              const action = left > 0 ? nextRefundAction(row.id) : null;
              return (
                <TableRow key={row.id}>
                  <TableCell className="tabular-nums">
                    {formatDate(row.completedAt ?? row.createdAt)}
                    {isMobile ? (
                      <span className="block text-muted-foreground">
                        {label(row.paymentMethod)}
                      </span>
                    ) : null}
                  </TableCell>
                  {isMobile ? null : (
                    <TableCell>
                      {row.paymentAccount?.name ?? label(row.paymentMethod)}
                    </TableCell>
                  )}
                  {isMobile ? null : (
                    <TableCell className="tabular-nums">
                      {row.referenceNo || "—"}
                    </TableCell>
                  )}
                  <TableCell className="text-right font-medium tabular-nums">
                    {row.entryType === "payment" ? null : "− "}
                    {money(num(row.amount))}
                  </TableCell>
                  <TableCell>{label(row.status)}</TableCell>
                  {anyRefundable ? (
                    <TableCell className="text-right">
                      {action ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          disabled={
                            refund.isPending ||
                            (action === "complete" && !refundAccountId)
                          }
                          title={
                            action === "complete" && !refundAccountId
                              ? "Choose the account to refund into"
                              : undefined
                          }
                          onClick={() =>
                            refund.mutate({
                              action,
                              amount: action === "complete" ? left : undefined,
                              paymentId: row.id,
                            })
                          }
                        >
                          <RotateCcw className="size-3.5" />
                          {action === "complete"
                            ? `Refund ${money(left)}`
                            : `${label(action)} refund`}
                        </Button>
                      ) : null}
                    </TableCell>
                  ) : null}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}
