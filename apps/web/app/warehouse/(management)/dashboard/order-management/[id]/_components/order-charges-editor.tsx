"use client";

import type {
  OrderChargeAmounts,
  OrderChargeEntries,
  OrderChargeKey,
} from "@bikalpo-project/api/lib/order-charges";
import { useState } from "react";
import { cn } from "@/lib/utils";

const ROWS: { key: OrderChargeKey; label: string; hint: string }[] = [
  { key: "discount", label: "Discount", hint: "% of subtotal" },
  { key: "vat", label: "VAT", hint: "% after discount" },
  { key: "delivery", label: "Delivery Charge", hint: "% of subtotal" },
  { key: "other", label: "Other Charge", hint: "% of subtotal" },
];

function formatMoney(value: number) {
  return `৳ ${value.toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;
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
    <div className="space-y-2.5">
      {ROWS.map(({ key, label, hint }) => {
        const entry = entries[key];
        const amount = amounts[key];
        const id = `charge-${key}`;
        return (
          <div key={key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
            <label htmlFor={id} className="text-muted-foreground">
              {label}
            </label>
            <span
              className={cn(
                "text-right font-medium tabular-nums",
                key === "discount" && amount > 0 && "text-red-600",
              )}
            >
              {key === "discount" && amount > 0 ? "-" : ""}
              {formatMoney(amount)}
            </span>
            <div className="col-span-2 flex items-center gap-2">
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
                      "h-7 w-8 rounded text-xs font-semibold transition-colors disabled:opacity-60",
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
                className="h-8 w-full min-w-0 rounded-md border bg-background px-2 text-right text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              />
              <span className="w-24 shrink-0 text-[11px] leading-tight text-muted-foreground">
                {entry.mode === "percent" ? hint : "fixed amount"}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
