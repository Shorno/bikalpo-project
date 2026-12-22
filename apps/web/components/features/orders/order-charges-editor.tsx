"use client";

import type {
  OrderChargeAmounts,
  OrderChargeEntries,
  OrderChargeKey,
} from "@bikalpo-project/api/lib/order-charges";
import { useState } from "react";
import { cn } from "@/lib/utils";

const ROWS: {
  key: OrderChargeKey;
  label: string;
  /** Shown on phones, where the full label doesn't fit on the line. */
  short: string;
  hint: string;
}[] = [
  {
    key: "discount",
    label: "Discount",
    short: "Discount",
    hint: "% of subtotal",
  },
  { key: "vat", label: "VAT", short: "VAT", hint: "% after discount" },
  {
    key: "delivery",
    label: "Delivery Charge",
    short: "Delivery",
    hint: "% of subtotal",
  },
  {
    key: "other",
    label: "Other Charge",
    short: "Other",
    hint: "% of subtotal",
  },
];

function formatMoney(value: number) {
  return `৳${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/**
 * Discount, VAT, Delivery Charge and Other Charge for a pending order. Each
 * is a percentage (the amount is worked out) or a fixed amount (client
 * document, 2026-12).
 */
export function OrderChargesEditor({
  entries,
  amounts,
  disabled,
  onChange,
}: {
  entries: OrderChargeEntries;
  amounts: OrderChargeAmounts;
  disabled?: boolean;
  onChange: (next: OrderChargeEntries) => void;
}) {
  // What the user is typing, so "7." can become 7.5.
  const [drafts, setDrafts] = useState<Partial<Record<OrderChargeKey, string>>>(
    {},
  );
  const set = (
    key: OrderChargeKey,
    patch: Partial<OrderChargeEntries[OrderChargeKey]>,
  ) => onChange({ ...entries, [key]: { ...entries[key], ...patch } });

  return (
    // One line per charge: label, %/৳, input, amount, beside each other
    // like the Subtotal and Grand Total lines (client 2026-12-14).
    <div className="space-y-1.5">
      {ROWS.map(({ key, label, short, hint }) => {
        const entry = entries[key];
        const amount = amounts[key];
        const id = `charge-${key}`;
        return (
          <div
            key={key}
            className="grid grid-cols-[minmax(0,1fr)_auto_3.5rem_4.5rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_4rem_5.5rem]"
          >
            <label
              htmlFor={id}
              title={label}
              className="truncate text-muted-foreground"
            >
              <span className="sm:hidden">{short}</span>
              <span className="max-sm:hidden">{label}</span>
            </label>
            <div
              role="group"
              aria-label={`${label} type`}
              className="inline-flex shrink-0 rounded-md border p-0.5"
            >
              {(["percent", "amount"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={disabled}
                  aria-pressed={entry.mode === mode}
                  onClick={() => {
                    if (entry.mode === mode) return;
                    setDrafts((current) => ({ ...current, [key]: "0" }));
                    set(key, { mode, value: 0 });
                  }}
                  className={cn(
                    "h-6 w-7 rounded text-xs font-semibold transition-colors disabled:opacity-60",
                    entry.mode === mode
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {mode === "percent" ? "%" : "৳"}
                </button>
              ))}
            </div>
            <input
              id={id}
              type="text"
              inputMode="decimal"
              disabled={disabled}
              title={entry.mode === "percent" ? hint : "Fixed amount"}
              value={drafts[key] ?? String(Math.round(entry.value * 100) / 100)}
              onChange={(event) => {
                const text = event.target.value.replace(/[^0-9.]/g, "");
                setDrafts((current) => ({ ...current, [key]: text }));
                const value = Number(text);
                set(key, {
                  value: Number.isFinite(value)
                    ? entry.mode === "percent"
                      ? Math.min(100, value)
                      : value
                    : 0,
                });
              }}
              onBlur={() =>
                setDrafts((current) => ({ ...current, [key]: undefined }))
              }
              className="h-7 w-full min-w-0 rounded-md border bg-background px-2 text-right text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            />
            <span
              className={cn(
                "text-right tabular-nums",
                key === "discount" && amount > 0 && "text-red-600",
              )}
            >
              {key === "discount" && amount > 0 ? "− " : ""}
              {formatMoney(amount)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
