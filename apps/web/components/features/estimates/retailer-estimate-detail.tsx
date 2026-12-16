"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Paperclip,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";
import { estimateLineName } from "./estimate-line";
import { BackLink } from "@/components/navigation/back-link";

const LIST = "/dashboard/estimates";

/** Where a received estimate stands for the buyer. */
export type ReceivedEstimateStatus = "waiting" | "rejected" | "converted";

export const RECEIVED_ESTIMATE_STATUS: Record<
  ReceivedEstimateStatus,
  { label: string; tone: string }
> = {
  waiting: {
    label: "Waiting",
    tone: "border-blue-200 bg-blue-50 text-blue-700",
  },
  rejected: {
    label: "Reject",
    tone: "border-red-200 bg-red-50 text-red-700",
  },
  converted: {
    label: "Convert",
    tone: "border-violet-200 bg-violet-50 text-violet-700",
  },
};

/** Sent or approved by the seller: waiting for the buyer's answer. */
export function receivedEstimateStatus(status: string): ReceivedEstimateStatus {
  if (status === "converted") return "converted";
  if (status === "rejected") return "rejected";
  return "waiting";
}

const money = (value: string | number | null | undefined) =>
  `৳${Number(value ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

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

/**
 * One estimate a wholesaler sent the retailer (client 2026-12-14), in the
 * wholesaler's Estimate Info layout. Accept turns it into a purchase order
 * straight away, which then follows the normal order flow; Reject ends it.
 */
export function RetailerEstimateDetail({ id }: { id: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ["retailerEstimates", "detail", id],
    queryFn: () => orpc.customer.getEstimateById.call({ id }),
    enabled: Number.isFinite(id),
  });
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["retailerEstimates"] });

  const accept = useMutation({
    mutationFn: () =>
      orpc.customer.convertEstimateToOrder.call({ estimateId: id }),
    onSuccess: (data) => {
      toast.success(
        data.alreadyConverted
          ? "This estimate is already an order"
          : "Estimate accepted. It is now a purchase order",
      );
      refresh();
      if (data.order?.id) router.push(`/dashboard/orders/${data.order.id}`);
    },
    onError: (error) =>
      toast.error(error.message || "Could not accept the estimate"),
  });
  const reject = useMutation({
    mutationFn: () => orpc.customer.rejectEstimate.call({ estimateId: id }),
    onSuccess: () => {
      toast.success("Estimate rejected");
      refresh();
    },
    onError: (error) =>
      toast.error(error.message || "Could not reject the estimate"),
  });

  if (detail.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const estimate = detail.data?.estimate;
  if (detail.isError || !estimate) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <BackButton />
        <div className="rounded-xl border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
          <AlertTriangle className="mx-auto mb-2 size-8 text-red-500" />
          Estimate not found or you do not have access.
        </div>
      </div>
    );
  }

  const status = receivedEstimateStatus(estimate.status);
  const shown = RECEIVED_ESTIMATE_STATUS[status];
  const supplier =
    estimate.warehouse?.warehouseName || estimate.warehouse?.name || "—";
  const discount = Number(estimate.discount ?? 0);
  const discountPercent = Number(estimate.discountPercent ?? 0);
  const vat = Number(estimate.vat ?? 0);
  const busy = accept.isPending || reject.isPending;
  const orderReference = estimate.orderReference;

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-5">
      <div className="flex items-center gap-2">
        <BackButton />
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          Estimate Info
        </h1>
      </div>

      <section className="rounded-xl border bg-background p-4 shadow-sm sm:p-5">
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <InfoRow label="Estimate ID" value={estimate.estimateNumber} />
          <InfoRow label="Supplier" value={supplier} />
          <InfoRow
            label="Phone"
            value={estimate.warehouse?.phoneNumber ?? "—"}
          />
          <InfoRow label="Estimate Date" value={dateOnly(estimate.createdAt)} />
          <div className="flex items-center justify-between gap-4 sm:justify-start">
            <dt className="w-32 shrink-0 text-muted-foreground">
              Order Reference
            </dt>
            <dd className="min-w-0 truncate text-right font-medium sm:text-left">
              {orderReference ? (
                <Link
                  href={`/dashboard/orders/${orderReference.id}`}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {orderReference.orderNumber}
                </Link>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 sm:justify-start">
            <dt className="w-32 shrink-0 text-muted-foreground">Status</dt>
            <dd>
              <Badge variant="outline" className={cn("border", shown.tone)}>
                {shown.label}
              </Badge>
            </dd>
          </div>
        </dl>
      </section>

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
                  <TableCell className="px-4 font-mono text-xs tabular-nums sm:px-5">
                    {item.productCode ?? "—"}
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
        <dl className="ml-auto max-w-sm space-y-1.5 border-t px-4 py-4 text-sm sm:px-5">
          <TotalRow label="Subtotal" value={money(estimate.subtotal)} />
          <TotalRow
            label={`Discount${discountPercent > 0 ? ` (${Number(discountPercent.toFixed(2))}%)` : ""}`}
            value={discount > 0 ? `− ${money(discount)}` : money(0)}
          />
          {vat > 0 ? <TotalRow label="VAT / Tax" value={money(vat)} /> : null}
          <div className="flex justify-between border-t pt-2 text-base font-semibold">
            <dt>Amount</dt>
            <dd className="tabular-nums">{money(estimate.total)}</dd>
          </div>
        </dl>
      </section>

      {estimate.notes || estimate.attachmentUrl ? (
        <section className="space-y-2 rounded-xl border bg-background p-4 shadow-sm sm:p-5">
          {estimate.attachmentUrl ? (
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
          ) : null}
          {estimate.notes ? (
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
              {estimate.notes}
            </p>
          ) : null}
        </section>
      ) : null}

      {status === "waiting" ? (
        <section className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/30 p-4 sm:p-5">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                disabled={busy}
                className="gap-2 bg-emerald-600 hover:bg-emerald-700"
              >
                {accept.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                Accept
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Accept {estimate.estimateNumber}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  It becomes a purchase order to {supplier} for{" "}
                  {money(estimate.total)}, delivered to your shop address.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => accept.mutate()}>
                  Accept
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={busy} className="gap-2">
                {reject.isPending ? (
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
                  {supplier} will see it as rejected. This can't be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() => reject.mutate()}
                >
                  Reject
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      ) : null}
    </div>
  );
}

function BackButton() {
  return (
    <Button asChild variant="ghost" size="icon" className="shrink-0">
      <BackLink href={LIST}>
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

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
