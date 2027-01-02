"use client";

import { Minus, Plus, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/**
 * The client's one cart (Check out.pdf, 2026-12-21): the same lines and
 * totals in the consumer's cart, the wholesaler store's cart and both
 * checkout pages. Product, size and rate on the first row; product ID, New or
 * Exchange and the quantity on the second.
 */
export type SaleMode = "new" | "exchange";

export type SaleLine = {
  key: string;
  name: string;
  productCode: string | null;
  size: string;
  variantId: number | null;
  sizes: Array<{ variantId: number; label: string }>;
  /** null when the product is sold without New / Exchange. */
  saleMode: SaleMode | null;
  canExchange: boolean;
  quantity: number;
  unitPrice: number;
  /** Why the line can't be ordered as it is. */
  problem?: string | null;
  /** Marks the whole line: the chosen seller can't deliver it. */
  unavailable?: boolean;
};

export type SaleLineActions = {
  onQuantity: (line: SaleLine, quantity: number) => void;
  onSize: (line: SaleLine, variantId: number) => void;
  onSaleMode: (line: SaleLine, mode: SaleMode) => void;
  onRemove: (line: SaleLine) => void;
  onClear: () => void;
  busy?: boolean;
};

export type SaleTotalsValue = {
  subtotal: number;
  discount: number;
  offerName?: string | null;
  vat: number;
  delivery: number;
  total: number;
};

/** The delivery charge of an open order until a shop is chosen. */
export const DELIVERY_BY_SHOP = "Set by the shop";

export function formatTaka(value: number) {
  return `৳${value.toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** The rate column: whole taka without decimals, as the client writes it. */
function formatRate(value: number) {
  return Number.isInteger(value)
    ? `৳${value.toLocaleString("en-BD")}`
    : formatTaka(value);
}

export function SaleHeader({
  lines,
  onClear,
  busy,
}: {
  lines: SaleLine[];
  onClear: () => void;
  busy?: boolean;
}) {
  const units = lines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold">Current sale</h2>
        <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
          {lines.length} {lines.length === 1 ? "line" : "lines"} · {units}{" "}
          {units === 1 ? "unit" : "units"}
        </p>
      </div>
      {lines.length > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-mr-2 h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
          onClick={onClear}
          disabled={busy}
        >
          Clear
        </Button>
      )}
    </div>
  );
}

const COLUMNS = "grid grid-cols-[minmax(0,1fr)_6.5rem_5.75rem] gap-2";

/** Lines with their column heads; the parent supplies the border around it. */
export function SaleLines({
  lines,
  actions,
}: {
  lines: SaleLine[];
  actions: SaleLineActions;
}) {
  return (
    <div className="divide-y">
      <div
        className={cn(COLUMNS, "px-4 py-2 text-xs text-muted-foreground")}
        aria-hidden="true"
      >
        <span>Product</span>
        <span className="pl-2.5">Variant</span>
        <span className="pr-6 text-right">Rate</span>
      </div>
      {lines.map((line) => (
        <SaleLineRow key={line.key} line={line} actions={actions} />
      ))}
    </div>
  );
}

function SaleLineRow({
  line,
  actions,
}: {
  line: SaleLine;
  actions: SaleLineActions;
}) {
  const { busy } = actions;
  return (
    <div
      className={cn(
        "space-y-2 px-4 py-3",
        line.unavailable && "bg-destructive/10",
      )}
    >
      <div className={cn(COLUMNS, "items-start")}>
        <span className="text-sm font-medium leading-snug">{line.name}</span>
        {line.sizes.length > 1 && line.variantId != null ? (
          <Select
            value={String(line.variantId)}
            onValueChange={(value) => actions.onSize(line, Number(value))}
            disabled={busy}
          >
            <SelectTrigger
              size="sm"
              className="-mt-1 w-full text-xs"
              aria-label={`Size of ${line.name}`}
            >
              <SelectValue placeholder={line.size} />
            </SelectTrigger>
            <SelectContent>
              {line.sizes.map((size) => (
                <SelectItem key={size.variantId} value={String(size.variantId)}>
                  {size.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="truncate pl-2.5 text-xs leading-5">{line.size}</span>
        )}
        <span className="flex items-start justify-end gap-1">
          <span className="text-sm font-medium tabular-nums">
            {formatRate(line.unitPrice)}
          </span>
          <button
            type="button"
            aria-label={`Remove ${line.name}`}
            className="-mr-1 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            onClick={() => actions.onRemove(line)}
            disabled={busy}
          >
            <X className="size-4" />
          </button>
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {line.productCode ? (
            <span className="tabular-nums">{line.productCode}</span>
          ) : null}
          {line.saleMode && line.canExchange ? (
            <Select
              value={line.saleMode}
              onValueChange={(value) =>
                actions.onSaleMode(line, value as SaleMode)
              }
              disabled={busy}
            >
              <SelectTrigger
                size="sm"
                className="text-xs text-foreground"
                aria-label={`New or Exchange for ${line.name}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="new">New</SelectItem>
                <SelectItem value="exchange">Exchange</SelectItem>
              </SelectContent>
            </Select>
          ) : line.saleMode ? (
            <span>{line.saleMode === "exchange" ? "Exchange" : "New"}</span>
          ) : null}
          {line.saleMode === "exchange" ? (
            <span className="whitespace-nowrap">
              Return {line.quantity} empty
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            1 Unit ×
          </span>
          <div className="flex items-center rounded-md border">
            <button
              type="button"
              aria-label={`One less ${line.name}`}
              className="p-1.5 hover:bg-muted disabled:opacity-50"
              onClick={() => actions.onQuantity(line, line.quantity - 1)}
              disabled={busy || line.quantity <= 1}
            >
              <Minus className="size-3.5" />
            </button>
            <span
              className="min-w-7 text-center text-sm font-medium tabular-nums"
              aria-live="polite"
            >
              {line.quantity}
            </span>
            <button
              type="button"
              aria-label={`One more ${line.name}`}
              className="p-1.5 hover:bg-muted disabled:opacity-50"
              onClick={() => actions.onQuantity(line, line.quantity + 1)}
              disabled={busy}
            >
              <Plus className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
      {line.problem ? (
        <p className="text-xs text-destructive">{line.problem}</p>
      ) : null}
    </div>
  );
}

function TotalRow({
  label,
  value,
  strong,
  className,
}: {
  label: ReactNode;
  /** An amount, or words while there is none yet. */
  value: number | string;
  strong?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-7 items-center justify-between gap-3",
        strong && "font-semibold",
        className,
      )}
    >
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular-nums">
        {typeof value === "number" ? formatTaka(value) : value}
      </span>
    </div>
  );
}

export function SaleTotals({
  totals,
  delivery,
  paid,
  updating,
  className,
}: {
  totals: SaleTotalsValue;
  /**
   * Off means the buyer collects from the store, at no charge. Left out for
   * an open order: the shop's offer sets the charge.
   */
  delivery?: {
    on: boolean;
    onChange: (on: boolean) => void;
    canSwitch: boolean;
  };
  /** Shows Paid and Due, on the wholesaler's checkout page only. */
  paid?: number;
  updating?: boolean;
  className?: string;
}) {
  const due = paid === undefined ? 0 : Math.max(0, totals.total - paid);
  return (
    <div
      className={cn(
        "space-y-0.5 bg-muted/40 px-4 py-3 text-sm",
        updating && "opacity-60",
        className,
      )}
      aria-busy={updating}
    >
      <TotalRow label="Subtotal" value={totals.subtotal} />
      <TotalRow label="Discount" value={totals.discount} />
      {totals.offerName ? (
        <p className="text-xs text-muted-foreground">
          Offer: {totals.offerName}
        </p>
      ) : null}
      <TotalRow label="VAT" value={totals.vat} />
      {delivery ? (
        <TotalRow
          label={
            <label className="inline-flex items-center gap-2">
              Delivery
              <Switch
                checked={delivery.on}
                onCheckedChange={delivery.onChange}
                disabled={!delivery.canSwitch}
                aria-label="Delivery"
              />
            </label>
          }
          value={totals.delivery}
        />
      ) : (
        <TotalRow label="Delivery" value={DELIVERY_BY_SHOP} />
      )}
      <TotalRow
        label="Grand Total"
        value={totals.total}
        strong
        className="mt-1 border-t pt-2"
      />
      {paid !== undefined ? (
        <>
          <TotalRow label="Paid" value={paid} />
          <TotalRow
            label="Due"
            value={due}
            strong
            className={cn(
              "border-t pt-1.5",
              due > 0 && "text-amber-700 dark:text-amber-400",
            )}
          />
        </>
      ) : null}
    </div>
  );
}
