"use client";

import Link from "next/link";
import { Loader2, Pencil } from "lucide-react";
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
  type ExpiryBatch,
  type ExpiryProduct,
  expiryProductId,
  formatExpiryDate,
} from "./expiry-stock-model";
import {
  ExpiryStatusIcon,
  type SaveExpiryAlertDays,
} from "./expiry-status-icon";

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

/** Brand | Variant | Stock rows of a batch, one per variant. */
function variantRows(batch: ExpiryBatch) {
  if (batch.parts.length > 0 && batch.parts.every((part) => part.label)) {
    return batch.parts.map((part) => ({
      key: String(part.variantId),
      brandName: part.brandName,
      label: part.label,
      leftQty: part.leftQty,
    }));
  }
  // Older responses carry only the labels.
  return [
    {
      key: "all",
      brandName: null,
      label: batch.variants.join(", "),
      leftQty: batch.leftQty,
    },
  ];
}

/**
 * The expanded Expired Products row, in the client's layout (2026-12-01):
 * product name (Product ID); per batch, Product Information (name, qty,
 * batch / lot, expiry alert) beside Supplier (Order ID, name, receiving
 * date), then Variant Stock as Brand | Variant | Stock | Expiry Date.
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
      <h3 className="text-[15px] font-semibold">
        {product.name}{" "}
        <span className="font-medium tabular-nums text-muted-foreground">
          ({expiryProductId(product)})
        </span>
      </h3>

      {product.batches.map((batch, index) => (
        <section
          key={batch.key}
          aria-label={`Batch ${batch.batchNo ?? index + 1}`}
          className={cn("space-y-4", index > 0 && "border-t pt-4")}
        >
          <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <InfoBlock title="Product Information">
              <InfoRow label="Product Name">{product.name}</InfoRow>
              <InfoRow label="Qty">
                <span className="tabular-nums">
                  {formatQuantity(batch.receivedQty)} {batch.unit}
                </span>
              </InfoRow>
              <InfoRow label="Batch/Lot ID">{batch.batchNo || "—"}</InfoRow>
              {index === 0 ? (
                <InfoRow label="Expiry Alert">
                  <AlertDays
                    product={product}
                    options={alertDayOptions}
                    onSave={onSaveAlertDays}
                  />
                </InfoRow>
              ) : null}
            </InfoBlock>
            <InfoBlock title="Supplier">
              <InfoRow label="Order ID">
                <span className="tabular-nums">{batch.invoiceNo || "—"}</span>
              </InfoRow>
              <InfoRow label="Supplier Name">
                {batch.supplierName || "—"}
              </InfoRow>
              <InfoRow label="Receiving Date">
                <span className="tabular-nums">
                  {receivedDate(batch, thisYear) ?? "—"}
                </span>
              </InfoRow>
            </InfoBlock>
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-medium">Variant Stock</h4>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 font-medium max-md:px-2"
                    >
                      Brand
                    </th>
                    <th
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 font-medium max-md:px-2"
                    >
                      Variant
                    </th>
                    <th
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 font-medium max-md:px-2"
                    >
                      Stock
                    </th>
                    <th
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 font-medium max-md:px-2"
                    >
                      Expiry Date
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {variantRows(batch).map((row) => (
                    <tr
                      key={row.key}
                      className="border-b align-top last:border-0"
                    >
                      <td className="px-3 py-2 max-md:px-2">
                        {row.brandName || "—"}
                      </td>
                      <td className="px-3 py-2 max-md:px-2">{row.label}</td>
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums max-md:px-2">
                        <span className="font-semibold">
                          {formatQuantity(row.leftQty)}
                        </span>{" "}
                        <span className="text-muted-foreground">
                          {batch.unit}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 max-md:px-2">
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          {formatExpiryDate(batch.expiryDate, thisYear, true)}
                          <ExpiryStatusIcon
                            status={batch.status}
                            className="size-4"
                          />
                        </span>
                        <span
                          className={cn(
                            "block text-xs",
                            DATE_TEXT[batch.status],
                          )}
                        >
                          {daysLeftText(batch.daysLeft)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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

function InfoBlock({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <h4 className="mb-2 border-b pb-1.5 text-sm font-medium">{title}</h4>
      <dl className="space-y-1.5 text-sm">{children}</dl>
    </div>
  );
}

function InfoRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  );
}

/**
 * Expiry Alert: "Before 5 Days" with a pencil that opens the choice of
 * how many days before expiry the product shows as expiring.
 */
function AlertDays({
  product,
  options,
  onSave,
}: {
  product: ExpiryProduct;
  options: number[];
  onSave: SaveExpiryAlertDays;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const choices = options.includes(product.alertDays)
    ? options
    : [...options, product.alertDays].sort((a, b) => a - b);
  const triggerId = `expiry-alert-${product.productId}`;

  const onChange = (value: string) => {
    const alertDays = Number(value);
    setEditing(false);
    if (alertDays === product.alertDays) return;
    setSaving(true);
    onSave({ productId: product.productId, alertDays })
      .then(() => toast.success(`Expiry alert set to ${alertDays} days`))
      .catch((err: Error) => toast.error(err.message || "Could not save"))
      .finally(() => setSaving(false));
  };

  if (editing) {
    return (
      <Select
        defaultOpen
        value={String(product.alertDays)}
        onValueChange={onChange}
        onOpenChange={(open) => {
          if (!open) setEditing(false);
        }}
      >
        <SelectTrigger
          id={triggerId}
          size="sm"
          aria-label="Expiry alert"
          className="h-7 w-32 tabular-nums"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {choices.map((days) => (
            <SelectItem key={days} value={String(days)}>
              Before {days} Days
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-6 text-muted-foreground"
        aria-label="Edit expiry alert"
        disabled={saving}
        onClick={() => setEditing(true)}
      >
        {saving ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Pencil className="size-3.5" />
        )}
      </Button>
      <span className="tabular-nums">Before {product.alertDays} Days</span>
    </span>
  );
}
