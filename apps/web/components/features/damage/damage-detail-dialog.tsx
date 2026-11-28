"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DAMAGE_TYPE_LABELS } from "./damage-entry-parts";

export type DamageDetailView = {
  entryNo: string;
  entryDate: string;
  enteredBy: string | null;
  damageType: string;
  entryMode?: string | null;
  status?: string | null;
  reference?: string | null;
  items: Array<{
    key: string;
    productCode: string | null;
    productName: string;
    variantLabel: string;
    quantityText: string;
  }>;
  totalText: string;
  proofImages: string[];
};

function formatDay(value: string) {
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

/**
 * Damage entry details in a modal (client, 2026-11-28: no follow-up action
 * and little data, so a modal, not a page). ID, who entered it, entry date
 * and type; then ID | Product Name | Variant | Quantity with the total.
 */
export function DamageDetailDialog({
  open,
  onOpenChange,
  loading,
  error,
  detail,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading: boolean;
  error?: string | null;
  detail: DamageDetailView | null;
  footer?: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] gap-4 overflow-y-auto p-4 sm:max-w-2xl sm:p-6">
        <DialogHeader>
          <DialogTitle>Damage details</DialogTitle>
          <DialogDescription className="sr-only">
            Products and quantities written off in this damage entry.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex h-32 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </div>
        ) : error || !detail ? (
          <p className="py-8 text-center text-sm text-destructive">
            {error || "Damage entry not found."}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-muted-foreground">ID</dt>
                <dd className="font-mono font-semibold">{detail.entryNo}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Entered by</dt>
                <dd className="font-medium">{detail.enteredBy || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Entry date</dt>
                <dd className="font-medium tabular-nums">
                  {formatDay(detail.entryDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Entry type</dt>
                <dd className="font-medium">
                  {DAMAGE_TYPE_LABELS[detail.damageType] ?? detail.damageType}
                  {detail.entryMode ? (
                    <span className="block text-xs font-normal text-muted-foreground">
                      {detail.entryMode}
                    </span>
                  ) : null}
                </dd>
              </div>
            </dl>

            {detail.status ? (
              <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
                {detail.status}
              </p>
            ) : null}
            {detail.reference ? (
              <p className="whitespace-pre-line text-sm text-muted-foreground">
                {detail.reference}
              </p>
            ) : null}

            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                  <tr>
                    <th
                      scope="col"
                      className="px-3 py-2 font-medium max-sm:px-2"
                    >
                      ID
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 font-medium max-sm:px-2"
                    >
                      Product Name
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 font-medium max-sm:px-2"
                    >
                      Variant
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right font-medium max-sm:px-2"
                    >
                      Quantity
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((item) => (
                    <tr key={item.key} className="border-t">
                      <td className="px-3 py-2 text-xs tabular-nums text-muted-foreground max-sm:px-2">
                        {item.productCode ?? "—"}
                      </td>
                      <td className="px-3 py-2 font-medium max-sm:px-2">
                        {item.productName}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground max-sm:px-2">
                        {item.variantLabel}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums max-sm:px-2">
                        {item.quantityText}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t bg-muted/30 font-semibold">
                    <td colSpan={3} className="px-3 py-2 max-sm:px-2">
                      Total
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums max-sm:px-2">
                      {detail.totalText}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {detail.proofImages.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {detail.proofImages.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="block"
                  >
                    {/* biome-ignore lint/performance/noImgElement: remote proof photos */}
                    <img
                      src={url}
                      alt="Damage proof"
                      className="size-24 rounded-md border object-cover"
                    />
                  </a>
                ))}
              </div>
            ) : null}
          </>
        )}

        {footer ? <DialogFooter>{footer}</DialogFooter> : null}
      </DialogContent>
    </Dialog>
  );
}
