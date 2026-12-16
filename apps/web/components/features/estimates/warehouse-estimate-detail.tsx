"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Paperclip,
  Pencil,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";
import { estimateLineName } from "./estimate-line";
import { BackLink } from "@/components/navigation/back-link";

const LIST = "/warehouse/dashboard/estimates";

type EstimateStatus =
  | "draft"
  | "pending"
  | "sent"
  | "approved"
  | "rejected"
  | "converted";

/** The client's status words, plus Pending (user's choice, 2026-12-13). */
export const ESTIMATE_STATUS_LABEL: Record<EstimateStatus, string> = {
  draft: "Draft",
  pending: "Pending",
  sent: "Waiting",
  approved: "Accept",
  rejected: "Reject",
  converted: "Convert",
};

export const ESTIMATE_STATUS_TONE: Record<EstimateStatus, string> = {
  draft: "border-slate-200 bg-slate-50 text-slate-700",
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  sent: "border-blue-200 bg-blue-50 text-blue-700",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  rejected: "border-red-200 bg-red-50 text-red-700",
  converted: "border-violet-200 bg-violet-50 text-violet-700",
};

function money(value: string | number | null | undefined) {
  return `৳${Number(value ?? 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

/** "03:06 PM, 27/03/2026", as in the client's mock. */
function stamp(value: string | Date | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const time = date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const day = date.toLocaleDateString("en-GB");
  return `${time}, ${day}`;
}

function dateOnly(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

type DiscountType = "percent" | "amount";
const APPROVAL_DISCOUNT_PERCENT = 5;

/**
 * One estimate, laid out as the client's "Estimate Info" view (2026-12-13),
 * updated per the 2026-12-14 meeting: header with Estimate Date and Order
 * Reference; Subtotal, Discount, VAT (when entered) and Amount only; the
 * attachment; and a Discount Control section at the bottom for a Pending
 * estimate, which changes the discount line before it is approved.
 */
export function WarehouseEstimateDetail({ id }: { id: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const detailQuery = useQuery({
    queryKey: ["warehouseEstimate", "detail", id],
    queryFn: () => orpc.warehouseEstimate.getEstimateDetail.call({ id }),
    enabled: Number.isFinite(id),
  });

  const [note, setNote] = useState("");
  // Discount Control: null until changed, so it starts at the saved discount.
  const [controlType, setControlType] = useState<DiscountType | null>(null);
  const [controlValue, setControlValue] = useState<string | null>(null);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["warehouseEstimate"] });

  const reviewMutation = useMutation({
    mutationFn: (input: {
      action: "approve" | "reject";
      discountType?: DiscountType;
      discountPercent?: number;
      discountAmount?: number;
    }) =>
      orpc.warehouseEstimate.reviewEstimate.call({
        id,
        action: input.action,
        discountType: input.discountType,
        discountPercent: input.discountPercent,
        discountAmount: input.discountAmount,
        note: note.trim() || undefined,
      }),
    onSuccess: (_, input) => {
      toast.success(
        input.action === "approve" ? "Estimate approved" : "Estimate rejected",
      );
      setNote("");
      setControlType(null);
      setControlValue(null);
      refresh();
    },
    onError: (error) =>
      toast.error(error.message || "Failed to update estimate"),
  });

  const sendMutation = useMutation({
    mutationFn: () => orpc.warehouseEstimate.sendEstimate.call({ id }),
    onSuccess: () => {
      toast.success("Estimate sent to customer");
      refresh();
    },
    onError: (error) => toast.error(error.message || "Failed to send estimate"),
  });

  const acceptMutation = useMutation({
    mutationFn: () => orpc.warehouseEstimate.acceptEstimate.call({ id }),
    onSuccess: (data) => {
      toast.success(
        data.alreadyConverted
          ? "Estimate was already converted"
          : "Estimate accepted and converted to order",
      );
      refresh();
      if (data.order?.id) {
        router.push(`/warehouse/dashboard/purchases/${data.order.id}`);
      }
    },
    onError: (error) =>
      toast.error(error.message || "Failed to accept estimate"),
  });

  // Reject an estimate another wholesaler sent this one (client 2026-12-14).
  const rejectReceivedMutation = useMutation({
    mutationFn: () =>
      orpc.warehouseEstimate.rejectReceivedEstimate.call({ id }),
    onSuccess: () => {
      toast.success("Estimate rejected");
      refresh();
    },
    onError: (error) =>
      toast.error(error.message || "Failed to reject estimate"),
  });

  const deleteMutation = useMutation({
    mutationFn: () => orpc.warehouseEstimate.deleteEstimate.call({ id }),
    onSuccess: () => {
      toast.success("Estimate deleted");
      refresh();
      router.push(LIST);
    },
    onError: (error) =>
      toast.error(error.message || "Failed to delete estimate"),
  });

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const estimate = detailQuery.data?.estimate;
  if (detailQuery.isError || !estimate) {
    return (
      <div className="space-y-4">
        <BackButton />
        <div className="rounded-xl border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
          <AlertTriangle className="mx-auto mb-2 size-8 text-red-500" />
          Estimate not found or you do not have access.
        </div>
      </div>
    );
  }

  const status = estimate.status as EstimateStatus;
  const isReceived = estimate.direction === "received";
  const canManage = estimate.canManage;
  const isPending = canManage && status === "pending";
  const isApproved = canManage && status === "approved";
  const canAcceptReceived =
    isReceived && (status === "sent" || status === "approved");
  // Estimates the wholesaler made itself (no salesman), until they become an
  // order (Edit also stops at Reject).
  const isOwn = canManage && !isReceived && !estimate.salesmanId;
  const canEdit = isOwn && status !== "converted" && status !== "rejected";
  const canDelete = isOwn && status !== "converted";
  const orderHref =
    status === "converted" && estimate.convertedOrderId
      ? isReceived
        ? `/warehouse/dashboard/purchases/${estimate.convertedOrderId}`
        : `/warehouse/dashboard/order-management/${estimate.convertedOrderId}`
      : null;

  const party = estimate.counterparty;
  const subtotal = Number(estimate.subtotal ?? 0);
  const vat = Number(estimate.vat ?? 0);
  const savedType: DiscountType = estimate.discountType ?? "percent";
  const savedValue =
    savedType === "amount"
      ? Number(estimate.discount ?? 0)
      : Number(estimate.discountPercent ?? 0);

  // Discount Control (Pending only); the totals show what it would give.
  const discountType = controlType ?? savedType;
  const rawValue = controlValue ?? String(savedValue);
  const parsedValue = Number.parseFloat(rawValue);
  const controlValid =
    rawValue.trim() !== "" &&
    Number.isFinite(parsedValue) &&
    parsedValue >= 0 &&
    (discountType === "amount" ? parsedValue <= subtotal : parsedValue <= 100);
  const controlChanged =
    isPending &&
    controlValid &&
    (discountType !== savedType || parsedValue !== savedValue);
  const discountAmount = controlChanged
    ? discountType === "amount"
      ? parsedValue
      : (subtotal * parsedValue) / 100
    : Number(estimate.discount ?? 0);
  const discountPercent = controlChanged
    ? discountType === "amount"
      ? subtotal > 0
        ? (parsedValue / subtotal) * 100
        : 0
      : parsedValue
    : Number(estimate.discountPercent ?? 0);
  const amount = controlChanged
    ? Math.max(0, subtotal - discountAmount + vat)
    : Number(estimate.total ?? 0);
  const busy =
    reviewMutation.isPending ||
    sendMutation.isPending ||
    acceptMutation.isPending ||
    rejectReceivedMutation.isPending ||
    deleteMutation.isPending;

  const timeline =
    status === "rejected"
      ? [
          { label: "Pending", at: estimate.createdAt, done: true },
          { label: "Reject", at: estimate.rejectedAt, done: true, bad: true },
        ]
      : [
          { label: "Pending", at: estimate.createdAt, done: true },
          {
            label: "Accept",
            at: estimate.approvedAt,
            done: Boolean(estimate.approvedAt) || status === "converted",
          },
          {
            label: "Convert",
            at: estimate.convertedAt,
            done: status === "converted",
          },
        ];

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BackButton received={isReceived} />
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Estimate Info
          </h1>
        </div>
        {(canEdit || canDelete) && (
          <div className="flex gap-2">
            {canEdit && (
              <Button asChild variant="outline" size="sm" className="gap-2">
                <Link href={`${LIST}/${estimate.id}/edit`}>
                  <Pencil className="size-4" />
                  Edit
                </Link>
              </Button>
            )}
            {canDelete && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2 text-destructive hover:text-destructive"
                    disabled={busy}
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      Delete {estimate.estimateNumber}?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      The customer will no longer see it. This can't be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() => deleteMutation.mutate()}
                    >
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        )}
      </div>

      {/* Estimate Info */}
      <section className="rounded-xl border bg-background p-4 shadow-sm sm:p-5">
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <InfoRow label="Estimate ID" value={estimate.estimateNumber} />
          <InfoRow
            label={isReceived ? "Supplier" : "Customer"}
            value={party?.name ?? "—"}
          />
          <InfoRow label="Phone" value={party?.phoneNumber ?? "—"} />
          <InfoRow label="Estimate Date" value={dateOnly(estimate.createdAt)} />
          <div className="flex items-center justify-between gap-4 sm:justify-start">
            <dt className="w-32 shrink-0 text-muted-foreground">
              Order Reference
            </dt>
            <dd className="min-w-0 truncate text-right font-medium sm:text-left">
              {estimate.orderReference && orderHref ? (
                <Link
                  href={orderHref}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {estimate.orderReference.orderNumber}
                </Link>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <InfoRow
            label="Reference"
            value={estimate.salesman?.name ?? "Direct (no salesman)"}
          />
          <div className="flex items-center justify-between gap-4 sm:justify-start">
            <dt className="w-32 shrink-0 text-muted-foreground">Status</dt>
            <dd>
              <Badge
                variant="outline"
                className={cn("border", ESTIMATE_STATUS_TONE[status])}
              >
                {ESTIMATE_STATUS_LABEL[status]}
              </Badge>
            </dd>
          </div>
        </dl>
      </section>

      {/* Product Breakdown */}
      <section className="overflow-hidden rounded-xl border bg-background shadow-sm">
        <h2 className="border-b px-4 py-3 text-sm font-semibold sm:px-5">
          Product Breakdown
        </h2>
        <div className="overflow-x-auto">
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="px-4 sm:px-5">Product ID</TableHead>
                <TableHead>Product Name</TableHead>
                <TableHead>Variant</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="px-4 text-right sm:px-5">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {estimate.items.map((item) => (
                <TableRow key={item.id}>
                  {/* 13-digit Product Code: Product ID + size + Type. */}
                  <TableCell className="px-4 font-mono text-xs tabular-nums sm:px-5">
                    {item.productCode ?? item.variant?.sku ?? "—"}
                  </TableCell>
                  <TableCell className="font-medium">
                    {estimateLineName(item)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {item.variantSize ?? item.productSize ?? "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.quantity.toLocaleString("en-IN")}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(item.unitPrice)}
                  </TableCell>
                  <TableCell className="px-4 text-right font-medium tabular-nums sm:px-5">
                    {money(item.totalPrice)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Totals (client 2026-12-14): Subtotal, Discount, VAT only when
            entered, Amount. A Pending estimate shows the Discount Control's
            figure here before it is approved. */}
        <dl className="ml-auto max-w-sm space-y-1.5 border-t px-4 py-4 text-sm sm:px-5">
          <TotalRow label="Subtotal" value={money(subtotal)} />
          <TotalRow
            label={`Discount${discountPercent > 0 ? ` (${Number(discountPercent.toFixed(2))}%)` : ""}`}
            value={discountAmount > 0 ? `− ${money(discountAmount)}` : money(0)}
            highlight={controlChanged}
          />
          {vat > 0 && <TotalRow label="VAT / Tax" value={money(vat)} />}
          <div className="flex justify-between border-t pt-2 text-base font-semibold">
            <dt>Amount</dt>
            <dd
              className={cn("tabular-nums", controlChanged && "text-primary")}
            >
              {money(amount)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Note and attachment */}
      {(estimate.notes || estimate.attachmentUrl || isPending) && (
        <section className="space-y-2 rounded-xl border bg-background p-4 shadow-sm sm:p-5">
          {estimate.attachmentUrl && (
            <a
              href={estimate.attachmentUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex max-w-full items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              <Paperclip className="size-4 shrink-0" />
              <span className="truncate">
                {estimate.attachmentName || "Attachment"}
              </span>
            </a>
          )}
          {estimate.notes && (
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
              {estimate.notes}
            </p>
          )}
          {isPending && (
            <div className="space-y-1.5">
              <Label htmlFor="estimate-note">Add Note</Label>
              <Textarea
                id="estimate-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="e.g. 5% Discount"
                rows={2}
                className="resize-none"
              />
            </div>
          )}
        </section>
      )}

      {/* Pending ── Accept ── Convert */}
      <section className="rounded-xl border bg-background p-4 shadow-sm sm:p-5">
        <ol className="flex items-start">
          {timeline.map((step, index) => (
            <li
              key={step.label}
              className="relative flex flex-1 flex-col items-center text-center"
            >
              {index < timeline.length - 1 && (
                <span
                  className={cn(
                    "absolute left-1/2 top-3 h-0.5 w-full",
                    timeline[index + 1].done ? "bg-primary" : "bg-border",
                  )}
                />
              )}
              <span
                className={cn(
                  "relative z-10 flex size-6 items-center justify-center rounded-full border-2 bg-background",
                  step.done &&
                    ("bad" in step && step.bad
                      ? "border-red-500 bg-red-500 text-white"
                      : "border-primary bg-primary text-primary-foreground"),
                )}
              >
                {step.done ? (
                  <Check className="size-3" strokeWidth={3} />
                ) : (
                  <span className="size-1.5 rounded-full bg-muted-foreground/40" />
                )}
              </span>
              <span className="mt-2 text-xs font-medium">{step.label}</span>
              <span className="mt-0.5 text-[11px] text-muted-foreground">
                {(step.done && stamp(step.at)) || "—"}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Discount Control (client 2026-12-14), for a Pending estimate */}
      {isPending && (
        <section className="space-y-3 rounded-xl border bg-background p-4 shadow-sm sm:p-5">
          <div>
            <h2 className="text-sm font-semibold">Discount Control</h2>
            <p className="text-xs text-muted-foreground">
              Change the discount before approving. The totals above update as
              you type.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Select disabled>
              <SelectTrigger className="w-full" aria-label="Select offer">
                <SelectValue placeholder="Select Offer" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No offers</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <div className="grid grid-cols-2 overflow-hidden rounded-md border">
                {(["percent", "amount"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-label={type === "percent" ? "Percent" : "Taka"}
                    aria-pressed={discountType === type}
                    className={cn(
                      "h-9 w-9 text-sm font-medium",
                      discountType === type
                        ? "bg-primary text-primary-foreground"
                        : "bg-background",
                    )}
                    onClick={() => {
                      if (type === discountType) return;
                      // Keep the same discount when switching how it is shown.
                      const keep =
                        type === "amount" ? discountAmount : discountPercent;
                      setControlValue(String(Math.round(keep * 100) / 100));
                      setControlType(type);
                    }}
                  >
                    {type === "percent" ? "%" : "৳"}
                  </button>
                ))}
              </div>
              <Input
                aria-label="Discount"
                className="w-32 text-right"
                inputMode="decimal"
                value={rawValue}
                onChange={(event) => setControlValue(event.target.value)}
              />
            </div>
          </div>
          {!controlValid ? (
            <p className="text-xs text-destructive">
              {discountType === "amount"
                ? "Enter an amount up to the subtotal."
                : "Enter a percentage from 0 to 100."}
            </p>
          ) : discountPercent > APPROVAL_DISCOUNT_PERCENT ? (
            <p className="text-xs text-amber-700">
              {Number(discountPercent.toFixed(2))}% is above 5%. Approving
              accepts it.
            </p>
          ) : null}
        </section>
      )}

      {/* Actions for where the estimate stands */}
      {(isPending || isApproved || canAcceptReceived || orderHref) && (
        <section className="flex flex-wrap gap-2 rounded-xl border bg-muted/30 p-4 sm:p-5">
          {isPending && (
            <>
              <Button
                onClick={() =>
                  reviewMutation.mutate(
                    controlChanged
                      ? {
                          action: "approve",
                          discountType,
                          discountPercent:
                            discountType === "percent" ? parsedValue : undefined,
                          discountAmount:
                            discountType === "amount" ? parsedValue : undefined,
                        }
                      : { action: "approve" },
                  )
                }
                disabled={busy || !controlValid}
                className="gap-2 bg-emerald-600 hover:bg-emerald-700"
              >
                {reviewMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                {controlChanged ? "Modify & Approve" : "Approve Estimate"}
              </Button>
              <Button
                variant="destructive"
                disabled={busy}
                className="gap-2"
                onClick={() => reviewMutation.mutate({ action: "reject" })}
              >
                <XCircle className="size-4" />
                Reject
              </Button>
            </>
          )}
          {isApproved && (
            <Button
              onClick={() => sendMutation.mutate()}
              disabled={busy}
              className="gap-2"
            >
              {sendMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
              Send to Customer
            </Button>
          )}
          {canAcceptReceived && (
            <Button
              onClick={() => acceptMutation.mutate()}
              disabled={busy}
              className="gap-2"
            >
              {acceptMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              Accept &amp; Create Order
            </Button>
          )}
          {canAcceptReceived && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" disabled={busy} className="gap-2">
                  {rejectReceivedMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <XCircle className="size-4" />
                  )}
                  Reject
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Reject {estimate.estimateNumber}?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {party?.name ?? "The supplier"} will see it as rejected.
                    This can't be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    onClick={() => rejectReceivedMutation.mutate()}
                  >
                    Reject
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          {orderHref && (
            <Button asChild variant="outline" className="gap-2">
              <Link href={orderHref}>
                <ExternalLink className="size-4" />
                View Order
              </Link>
            </Button>
          )}
        </section>
      )}

    </div>
  );
}

function BackButton({ received = false }: { received?: boolean }) {
  return (
    <Button asChild variant="ghost" size="icon" className="shrink-0">
      <BackLink href={received ? `${LIST}/received` : LIST}>
        <ArrowLeft className="size-5" />
        <span className="sr-only">Back to Estimates</span>
      </BackLink>
    </Button>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 sm:justify-start">
      <dt className="w-32 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium sm:text-left">
        {value}
      </dd>
    </div>
  );
}

function TotalRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("tabular-nums", highlight && "font-medium text-primary")}>
        {value}
      </dd>
    </div>
  );
}
