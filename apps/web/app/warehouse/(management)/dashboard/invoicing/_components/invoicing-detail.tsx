"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Package,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import {
  Field,
  Panel,
} from "@/components/features/purchases/purchase-order-detail-view";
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
import { orpc } from "@/utils/orpc";
import { ORDER_TYPE_LABELS } from "../../order-management/_components/order-columns";
import { INVOICING_STATUS } from "./dispatch-columns";

const LIST_HREF = "/warehouse/dashboard/invoicing";

type FulfillmentMode = "delivery" | "self_pickup";
type Detail = Awaited<ReturnType<typeof orpc.warehouse.getOrderDetail.call>>;
type Item = Detail["order"]["items"][number];

const toNumber = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value: number) =>
  `৳${(Math.round(value * 100) / 100).toLocaleString("en-IN")}`;

function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const deliveryLabel = (
  invoice: NonNullable<Detail["invoicing"]>["invoices"][number],
) => {
  if (invoice.deliveryStatus === "delivered") return "Delivered";
  if (invoice.awaitingPickup) return "Awaiting pickup";
  if (invoice.needsFulfillmentConfig) return "Choose delivery mode";
  if (invoice.fulfillmentMode === "self_pickup") return "Self pickup";
  return "Delivery";
};

/**
 * One order's invoicing (client 2026-12-14), laid out like the order detail:
 * the order's header, the accepted lines, the invoices made so far, then
 * Invoicing: Accepted · Invoice (faded stock until typed) · Remaining.
 * Remaining starts at what is still un-invoiced and drops as you type, so a
 * part can be invoiced now and the rest later.
 */
export function InvoicingDetail({ orderId }: { orderId: number }) {
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [typed, setTyped] = useState<Record<number, number>>({});
  const [mode, setMode] = useState<FulfillmentMode>("delivery");
  const [otp, setOtp] = useState("");
  const [viewInvoiceId, setViewInvoiceId] = useState<number | null>(null);
  const [savedForDelivery, setSavedForDelivery] = useState<string | null>(null);

  const detail = useQuery({
    queryKey: ["warehouse", "order-management-detail", orderId],
    queryFn: () => orpc.warehouse.getOrderDetail.call({ orderId }),
    enabled: Number.isFinite(orderId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["warehouse", "order-management-detail", orderId],
    });
    queryClient.invalidateQueries({
      queryKey: ["warehouse", "dispatch-dashboard"],
    });
    queryClient.invalidateQueries({
      queryKey: ["warehouse", "order-management"],
    });
  };

  const createInvoice = useMutation({
    mutationFn: (
      input: Parameters<typeof orpc.warehouse.confirmDispatch.call>[0],
    ) => orpc.warehouse.confirmDispatch.call(input),
    onSuccess: (result) => {
      toast.success(result.message || "Invoice created");
      setTyped({});
      setOtp("");
      setSavedForDelivery(
        result.fulfillmentMode === "delivery" ? result.invoiceNumber : null,
      );
      refresh();
    },
    onError: (error) =>
      toast.error(error.message || "Could not create the invoice"),
  });

  const verifyPickup = useMutation({
    mutationFn: (input: { invoiceId: number; otp: string }) =>
      orpc.warehouse.verifySelfPickupOtp.call(input),
    onSuccess: (result) => {
      toast.success(result.message || "Self pickup completed");
      setOtp("");
      refresh();
    },
    onError: (error) => toast.error(error.message || "Invalid pickup code"),
  });

  if (detail.isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  const data = detail.data;
  if (detail.isError || !data) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-sm flex-col items-center justify-center text-center">
        <Package className="mb-3 size-10 text-muted-foreground/40" />
        <h1 className="text-base font-semibold">Order not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This order does not exist or is not on your account.
        </p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link href={LIST_HREF}>Back to Invoicing</Link>
        </Button>
      </div>
    );
  }

  const { order, invoicing, sourceEstimate } = data;
  const lineOf = new Map(
    (invoicing?.lines ?? []).map((line) => [line.orderItemId, line]),
  );
  const rateOf = (item: Item) =>
    toNumber(item.modifiedUnitPrice ?? item.unitPrice);
  const remainingOf = (item: Item) => lineOf.get(item.id)?.remainingQty ?? 0;
  const acceptedOf = (item: Item) =>
    lineOf.get(item.id)?.approvedQty ?? item.approvedQty;
  // Lines the seller accepted none of don't take part in invoicing.
  const lines = order.items.filter((item) => acceptedOf(item) > 0);

  const invoices = invoicing?.invoices ?? [];
  const pickupInvoice = invoices.find((invoice) => invoice.awaitingPickup);
  const unconfiguredInvoice = [...invoices]
    .reverse()
    .find((invoice) => invoice.needsFulfillmentConfig);
  const totalRemaining = lines.reduce(
    (sum, item) => sum + remainingOf(item),
    0,
  );
  const canInvoice =
    !!invoicing?.eligible && totalRemaining > 0 && !pickupInvoice;
  const status = invoicing?.status ?? "ready_for_dispatch";
  const shown = INVOICING_STATUS[status];

  const acceptedValue = lines.reduce(
    (sum, item) => sum + acceptedOf(item) * rateOf(item),
    0,
  );
  const invoicedValue = invoices.reduce(
    (sum, invoice) => sum + toNumber(invoice.grandTotal),
    0,
  );
  const typedTotal = lines.reduce(
    (sum, item) => sum + (typed[item.id] ?? 0) * rateOf(item),
    0,
  );
  const typedLines = lines
    .map((item) => ({ orderItemId: item.id, quantity: typed[item.id] ?? 0 }))
    .filter((line) => line.quantity > 0);
  const busy = createInvoice.isPending || verifyPickup.isPending;
  const latestInvoice = invoices.at(-1);

  const setTypedQty = (item: Item, raw: string) => {
    setTyped((current) => {
      const next = { ...current };
      if (raw === "") delete next[item.id];
      else
        next[item.id] = Math.min(
          remainingOf(item),
          Math.max(0, Math.floor(Number(raw) || 0)),
        );
      return next;
    });
  };
  const fillRemaining = () =>
    setTyped(
      Object.fromEntries(
        lines
          .filter((item) => remainingOf(item) > 0)
          .map((item) => [item.id, remainingOf(item)]),
      ),
    );

  const submit = () => {
    if (typedLines.length === 0) {
      toast.error("Type how many to invoice for at least one product");
      return;
    }
    createInvoice.mutate({
      mode: "create",
      orderId: order.id,
      strategy: "partial",
      items: typedLines,
      fulfillmentMode: mode,
    });
  };

  /** The Invoice box: current stock as faded text until the seller types. */
  const invoiceInput = (item: Item) => {
    const remaining = remainingOf(item);
    const stock = toNumber(item.stock?.availableQty);
    return (
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={remaining}
        value={typed[item.id] ?? ""}
        placeholder={stock.toLocaleString("en-IN")}
        disabled={busy || remaining <= 0}
        aria-label={`Quantity of ${item.productName} to invoice, ${stock} in stock`}
        title={`${stock} in stock, ${remaining} left to invoice`}
        onChange={(event) => setTypedQty(item, event.target.value)}
        className={cn(
          "h-8 rounded-md border bg-background px-2 text-right text-sm tabular-nums outline-none transition-colors [appearance:textfield] focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-muted [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          isMobile ? "w-16" : "w-20",
          stock < remaining
            ? "placeholder:text-red-400"
            : "placeholder:text-muted-foreground/70",
        )}
      />
    );
  };

  const lineName = (item: Item) => (
    <>
      {item.productName}
      {item.saleType ? (
        <span className="text-muted-foreground"> - {item.saleType}</span>
      ) : null}
    </>
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href={LIST_HREF}>
            <ArrowLeft className="size-4" />
            Back
          </Link>
        </Button>
        <h1 className="min-w-0 truncate text-base font-semibold sm:text-lg">
          Invoicing · {order.orderNumber}
        </h1>
        <span
          className={cn(
            "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
            shown.tone,
          )}
        >
          {shown.label}
        </span>
      </header>

      <Panel title="Order Information">
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          <Field label="Order ID" mono>
            <Link
              href={`/warehouse/dashboard/order-management/${order.id}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              {order.orderNumber}
            </Link>
          </Field>
          <Field label="Customer">{order.customerName || "—"}</Field>
          <Field label="Mobile" mono>
            {order.customerPhone || "—"}
          </Field>
          <Field label="Invoice Date">
            {formatDate(latestInvoice?.createdAt)}
          </Field>
          <Field label="Source">
            {ORDER_TYPE_LABELS[order.type ?? "direct"] ?? "Direct"}
          </Field>
          <Field label="Reference" mono>
            {sourceEstimate ? (
              <Link
                href={`/warehouse/dashboard/estimates/${sourceEstimate.id}`}
                className="text-primary underline-offset-4 hover:underline"
              >
                {sourceEstimate.estimateNumber}
              </Link>
            ) : (
              "—"
            )}
          </Field>
        </dl>
      </Panel>

      <Panel title="Order Details" flush>
        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? (
            <colgroup>
              <col className="w-[52%]" />
              <col className="w-[18%]" />
              <col className="w-[30%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              {isMobile ? null : <TableHead>Product ID</TableHead>}
              <TableHead>Product Name</TableHead>
              {isMobile ? null : <TableHead>Variant</TableHead>}
              <TableHead className="text-right">Accepted</TableHead>
              {isMobile ? null : (
                <TableHead className="text-right">Rate</TableHead>
              )}
              <TableHead className="text-right">Value</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((item) =>
              isMobile ? (
                <TableRow key={item.id}>
                  <TableCell className="whitespace-normal align-top">
                    <span className="block font-medium">{lineName(item)}</span>
                    <span className="block text-muted-foreground">
                      {[item.variantSize, money(rateOf(item))]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <span className="block tabular-nums text-muted-foreground">
                      {item.productCode ?? "—"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right align-top tabular-nums">
                    {acceptedOf(item)}
                  </TableCell>
                  <TableCell className="text-right align-top tabular-nums">
                    {money(acceptedOf(item) * rateOf(item))}
                  </TableCell>
                </TableRow>
              ) : (
                <TableRow key={item.id}>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {item.productCode ?? "—"}
                  </TableCell>
                  <TableCell className="font-medium">
                    {lineName(item)}
                  </TableCell>
                  <TableCell>{item.variantSize ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {acceptedOf(item)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(rateOf(item))}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(acceptedOf(item) * rateOf(item))}
                  </TableCell>
                </TableRow>
              ),
            )}
          </TableBody>
        </Table>
        <div className="flex justify-between gap-4 border-t px-4 py-3 text-sm font-semibold">
          <span>Accepted Value</span>
          <span className="tabular-nums">{money(acceptedValue)}</span>
        </div>
      </Panel>

      <Panel title="Invoice Summary" flush>
        {invoices.length === 0 ? (
          <p className="px-4 py-5 text-sm text-muted-foreground">
            No invoices yet for this order.
          </p>
        ) : (
          <Table className={isMobile ? "text-xs" : undefined}>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Invoice ID</TableHead>
                {isMobile ? null : <TableHead>Date</TableHead>}
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Delivery</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((invoice) => (
                <TableRow
                  key={invoice.id}
                  className="cursor-pointer"
                  onClick={() => setViewInvoiceId(invoice.id)}
                >
                  <TableCell className="font-medium tabular-nums">
                    {invoice.invoiceNumber}
                  </TableCell>
                  {isMobile ? null : (
                    <TableCell className="text-muted-foreground">
                      {formatDate(invoice.createdAt)}
                    </TableCell>
                  )}
                  <TableCell className="text-right tabular-nums">
                    {money(toNumber(invoice.grandTotal))}
                  </TableCell>
                  <TableCell className="text-right">
                    {deliveryLabel(invoice)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <div className="flex justify-between gap-4 border-t px-4 py-3 text-sm">
          <span className="text-muted-foreground">Invoiced so far</span>
          <span className="font-semibold tabular-nums">
            {money(invoicedValue)}
          </span>
        </div>
      </Panel>

      {savedForDelivery ? (
        <section className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/60 px-4 py-3 text-sm text-blue-900">
          <Truck className="mt-0.5 size-4 shrink-0 text-blue-600" />
          <div className="min-w-0">
            Invoice {savedForDelivery} is ready in Delivery Management. Create a
            delivery group when you're ready to assign a rider.{" "}
            <Link
              href="/warehouse/dashboard/delivery-management"
              className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline"
            >
              Open Delivery Management
              <ExternalLink className="size-3" />
            </Link>
          </div>
        </section>
      ) : null}

      {pickupInvoice ? (
        <Panel title="Complete Self Pickup">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1.5 text-sm">
              <span className="text-muted-foreground">
                Ask the customer for the pickup code of{" "}
                {pickupInvoice.invoiceNumber}
              </span>
              <input
                inputMode="numeric"
                maxLength={4}
                value={otp}
                onChange={(event) =>
                  setOtp(event.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="0000"
                className="h-10 w-36 rounded-lg border bg-background px-3 text-center font-mono text-lg tracking-widest outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <Button
              disabled={busy || otp.length !== 4}
              onClick={() =>
                verifyPickup.mutate({ invoiceId: pickupInvoice.id, otp })
              }
              className="gap-2"
            >
              {verifyPickup.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              Complete Pickup
            </Button>
          </div>
        </Panel>
      ) : unconfiguredInvoice ? (
        <Panel title="Delivery Mode">
          <p className="mb-3 text-sm text-muted-foreground">
            Choose how {unconfiguredInvoice.invoiceNumber} reaches the customer.
          </p>
          <DeliveryModePicker value={mode} onChange={setMode} />
          <div className="mt-3 flex justify-end">
            <Button
              disabled={busy}
              onClick={() =>
                createInvoice.mutate({
                  mode: "configure",
                  invoiceId: unconfiguredInvoice.id,
                  fulfillmentMode: mode,
                })
              }
            >
              {createInvoice.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              Save Delivery Mode
            </Button>
          </div>
        </Panel>
      ) : null}

      {canInvoice ? (
        <Panel title="Invoicing" flush>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-sm">
            <span className="text-muted-foreground">
              Type how many to invoice now. The faded number is your stock.
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={fillRemaining}
            >
              Invoice all remaining
            </Button>
          </div>
          {isMobile ? (
            <ul className="divide-y">
              {lines.map((item) => {
                const left = remainingOf(item) - (typed[item.id] ?? 0);
                return (
                  <li key={item.id} className="space-y-2 px-4 py-3 text-sm">
                    <div>
                      <span className="block font-medium">
                        {lineName(item)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {[item.variantSize, item.productCode]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 items-start gap-2 text-xs">
                      <div>
                        <span className="block text-muted-foreground">
                          Accepted
                        </span>
                        <span className="flex h-8 items-center text-sm tabular-nums">
                          {acceptedOf(item)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-muted-foreground">
                          Invoice
                        </span>
                        {invoiceInput(item)}
                      </div>
                      <div className="text-right">
                        <span className="block text-muted-foreground">
                          Remaining
                        </span>
                        <span
                          className={cn(
                            "flex h-8 items-center justify-end text-sm font-semibold tabular-nums",
                            left > 0 && "text-amber-700",
                          )}
                        >
                          {left}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead>Product ID</TableHead>
                  <TableHead>Product Name</TableHead>
                  <TableHead>Variant</TableHead>
                  <TableHead className="text-right">Accepted</TableHead>
                  <TableHead className="text-right">Invoice</TableHead>
                  <TableHead className="text-right">Remaining</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((item) => {
                  const left = remainingOf(item) - (typed[item.id] ?? 0);
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {item.productCode ?? "—"}
                      </TableCell>
                      <TableCell className="font-medium">
                        {lineName(item)}
                      </TableCell>
                      <TableCell>{item.variantSize ?? "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {acceptedOf(item)}
                      </TableCell>
                      <TableCell className="text-right">
                        {invoiceInput(item)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-semibold tabular-nums",
                          left > 0 ? "text-amber-700" : "text-muted-foreground",
                        )}
                      >
                        {left}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <div className="space-y-3 border-t px-4 py-4">
            <DeliveryModePicker value={mode} onChange={setMode} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Invoice Total
                </p>
                <p className="text-lg font-semibold tabular-nums">
                  {money(typedTotal)}
                </p>
              </div>
              <Button
                disabled={busy || typedLines.length === 0}
                onClick={submit}
                className="gap-2 bg-violet-600 hover:bg-violet-700"
              >
                {createInvoice.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <FileText className="size-4" />
                )}
                Create Invoice
              </Button>
            </div>
          </div>
        </Panel>
      ) : !invoicing ? (
        <section className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          This order's invoices don't match its lines, so it can't be invoiced
          here. Check it in Order Management.
        </section>
      ) : !invoicing.eligible ? (
        <section className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          This order can't be invoiced yet. Accept it in Order Management first
          {order.requiresBuyerAcceptance
            ? ", and wait for the customer to accept the changed quantities"
            : ""}
          .
        </section>
      ) : totalRemaining === 0 ? (
        <section className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="size-4 shrink-0" />
          Every accepted quantity is invoiced.
        </section>
      ) : null}

      <InvoicePreviewDialog
        invoiceId={viewInvoiceId}
        onClose={() => setViewInvoiceId(null)}
      />
    </div>
  );
}

function DeliveryModePicker({
  value,
  onChange,
}: {
  value: FulfillmentMode;
  onChange: (value: FulfillmentMode) => void;
}) {
  const options: { value: FulfillmentMode; title: string; hint: string }[] = [
    {
      value: "delivery",
      title: "Delivery",
      hint: "Delivery charge applies. The invoice goes to Delivery Management.",
    },
    {
      value: "self_pickup",
      title: "Self Pickup",
      hint: "No delivery charge. Complete it with the customer's pickup code.",
    },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Delivery mode"
      className="grid gap-2 sm:grid-cols-2"
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
              selected ? "border-blue-500 bg-blue-50/50" : "hover:bg-muted/40",
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2",
                selected
                  ? "border-blue-600 bg-blue-600"
                  : "border-muted-foreground/40",
              )}
            >
              {selected ? (
                <span className="size-1.5 rounded-full bg-white" />
              ) : null}
            </span>
            <span>
              <span className="block text-sm font-medium">{option.title}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {option.hint}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
