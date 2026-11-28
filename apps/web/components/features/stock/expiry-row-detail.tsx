"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatQuantity } from "./realtime-stock-model";
import {
  daysLeftText,
  EXPIRY_STATUS_LABELS,
  type ExpiryBatch,
  type ExpiryProduct,
  expiryProductId,
  formatExpiryDate,
} from "./expiry-stock-model";
import { ExpiryStatusIcon, type SaveExpiryAlertDays } from "./expiry-status-icon";

const BADGE: Record<ExpiryProduct["status"], string> = {
  expired:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300",
  expiring:
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300",
};

const DATE_TEXT: Record<ExpiryBatch["status"], string> = {
  expired: "text-red-600 dark:text-red-400",
  expiring: "text-amber-700 dark:text-amber-400",
  ok: "text-muted-foreground",
};

function receivedDate(batch: ExpiryBatch, thisYear: number) {
  const received = new Date(batch.receivedAt);
  if (Number.isNaN(received.getTime())) return null;
  return formatExpiryDate(
    [
      received.getFullYear(),
      String(received.getMonth() + 1).padStart(2, "0"),
      String(received.getDate()).padStart(2, "0"),
    ].join("-"),
    thisYear,
    true,
  );
}

type ReceiptGroup = {
  key: string;
  supplierName: string | null;
  orderId: string | null;
  receivedOn: string | null;
  batches: ExpiryBatch[];
};

/**
 * Batches grouped by the purchase or order they came in on, so the supplier
 * name, Order ID and received date sit above their table (client,
 * 2026-11-28) instead of under every batch.
 */
function groupByReceipt(batches: ExpiryBatch[], thisYear: number) {
  const groups = new Map<string, ReceiptGroup>();
  for (const batch of batches) {
    const receivedOn = receivedDate(batch, thisYear);
    const key = [batch.supplierName ?? "", batch.invoiceNo ?? "", receivedOn ?? ""].join("|");
    const group = groups.get(key) ?? {
      key,
      supplierName: batch.supplierName,
      orderId: batch.invoiceNo,
      receivedOn,
      batches: [],
    };
    group.batches.push(batch);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/**
 * The expanded Expired Products row: the status with its alert days, every
 * batch still holding stock (sold / received, what is left, expiry), and
 * Create Damage for the expired batches.
 */
export function ExpiryRowDetail({
  product,
  alertDayOptions,
  onSaveAlertDays,
  damageHref,
}: {
  product: ExpiryProduct;
  alertDayOptions: number[];
  onSaveAlertDays: SaveExpiryAlertDays;
  damageHref: string | null;
}) {
  const thisYear = new Date().getFullYear();

  return (
    <div className="sticky left-0 w-full max-w-3xl @3xl/catalog:mx-auto min-w-0 space-y-4 px-5 py-4 max-md:px-3 max-md:py-3">
      <h3 className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[15px] font-semibold">
        {product.name}
        <span className="text-sm font-medium tabular-nums text-muted-foreground">
          {expiryProductId(product)}
        </span>
      </h3>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-muted-foreground">Status:</span>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
              BADGE[product.status],
            )}
          >
            <ExpiryStatusIcon status={product.status} className="size-3.5" />
            {EXPIRY_STATUS_LABELS[product.status]}
          </span>
        </div>
        <AlertDays
          product={product}
          options={alertDayOptions}
          onSave={onSaveAlertDays}
        />
      </div>

      {groupByReceipt(product.batches, thisYear).map((group) => (
        <section
          key={group.key}
          aria-label={`Batches from ${group.supplierName ?? "unknown supplier"}`}
          className="space-y-2"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
            <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1">
              <span className="min-w-0">
                <span className="text-muted-foreground">Name: </span>
                <span className="font-medium">{group.supplierName ?? "—"}</span>
              </span>
              <span>
                <span className="text-muted-foreground">Received: </span>
                <span className="tabular-nums">{group.receivedOn ?? "—"}</span>
              </span>
            </div>
            <span className="ml-auto text-right">
              <span className="text-muted-foreground">Order ID: </span>
              <span className="font-medium tabular-nums">{group.orderId ?? "—"}</span>
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium max-md:px-2">
                    Batch
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium max-md:px-2">
                    Variant
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium max-md:hidden">
                    Sold / Received
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium max-md:px-2">
                    Left
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium max-md:px-2">
                    Expiry
                  </th>
                </tr>
              </thead>
              <tbody>
                {group.batches.map((batch) => (
                  <tr key={batch.key} className="border-b align-top last:border-0">
                    <td className="px-3 py-2 font-medium max-md:px-2">
                      {batch.batchNo || "No batch no."}
                    </td>
                    <td className="px-3 py-2 max-md:px-2">{batch.variants.join(", ")}</td>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-muted-foreground max-md:hidden">
                      {formatQuantity(batch.soldQty)} / {formatQuantity(batch.receivedQty)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums max-md:px-2">
                      <span className="font-semibold">{formatQuantity(batch.leftQty)}</span>{" "}
                      <span className="text-muted-foreground">{batch.unit}</span>
                      <span className="block text-xs text-muted-foreground md:hidden">
                        {formatQuantity(batch.soldQty)} / {formatQuantity(batch.receivedQty)} sold
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 max-md:px-2">
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        {formatExpiryDate(batch.expiryDate, thisYear, true)}
                        <ExpiryStatusIcon status={batch.status} className="size-4" />
                      </span>
                      <span className={cn("block text-xs", DATE_TEXT[batch.status])}>
                        {daysLeftText(batch.daysLeft)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {damageHref ? (
        <div className="flex justify-end">
          <Button asChild size="sm" variant="destructive">
            <Link href={damageHref}>Create Damage</Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** How many days before expiry the product shows as expiring. */
function AlertDays({
  product,
  options,
  onSave,
}: {
  product: ExpiryProduct;
  options: number[];
  onSave: SaveExpiryAlertDays;
}) {
  const [saving, setSaving] = useState(false);
  const choices = options.includes(product.alertDays)
    ? options
    : [...options, product.alertDays].sort((a, b) => a - b);
  const triggerId = `expiry-alert-${product.productId}`;

  const onChange = (value: string) => {
    const alertDays = Number(value);
    if (alertDays === product.alertDays) return;
    setSaving(true);
    onSave({ productId: product.productId, alertDays })
      .then(() => toast.success(`Expiry alert set to ${alertDays} days`))
      .catch((err: Error) => toast.error(err.message || "Could not save"))
      .finally(() => setSaving(false));
  };

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={triggerId} className="text-muted-foreground">
        Alert before
      </label>
      <Select
        value={String(product.alertDays)}
        onValueChange={onChange}
        disabled={saving}
      >
        <SelectTrigger id={triggerId} size="sm" className="h-8 w-28 tabular-nums">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {choices.map((days) => (
            <SelectItem key={days} value={String(days)}>
              {days} days
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {saving ? (
        <Loader2 aria-label="Saving" className="size-4 animate-spin text-muted-foreground" />
      ) : null}
    </div>
  );
}
