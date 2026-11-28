"use client";

import { Loader2, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * Pieces of the damage entry form shared by the retailer and the warehouse
 * (client review, 2026-11-28): damage type as a dropdown on one line with
 * the occurrence date and reference, products picked from a search modal
 * opened from the table's empty row, and a table of ID | Product Name |
 * Variant | Damage Qty.
 */

export type DamageType = "physical" | "expired" | "lost";

export const DAMAGE_TYPE_OPTIONS: Array<{ value: DamageType; label: string }> =
  [
    { value: "physical", label: "Physical Damage" },
    { value: "expired", label: "Expired" },
    { value: "lost", label: "Lost / Missing" },
  ];

export const DAMAGE_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  DAMAGE_TYPE_OPTIONS.map((option) => [option.value, option.label]),
);

export function formatDamageQty(value: number) {
  return Number.isInteger(value)
    ? value.toLocaleString()
    : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

/** Damage type, occurrence date and reference on one line. */
export function DamageInfoRow({
  damageType,
  onDamageTypeChange,
  entryDate,
  onEntryDateChange,
  reference,
  onReferenceChange,
  maxDate,
}: {
  damageType: DamageType | null;
  onDamageTypeChange: (value: DamageType) => void;
  entryDate: string;
  onEntryDateChange: (value: string) => void;
  reference: string;
  onReferenceChange: (value: string) => void;
  maxDate?: string;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <div className="space-y-1.5">
        <Label htmlFor="damage-type">
          Damage type <span className="text-destructive">*</span>
        </Label>
        <Select
          value={damageType ?? undefined}
          onValueChange={(value) => onDamageTypeChange(value as DamageType)}
        >
          <SelectTrigger id="damage-type" className="w-full">
            <SelectValue placeholder="Select damage type" />
          </SelectTrigger>
          <SelectContent>
            {DAMAGE_TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="damage-date">Occurrence date</Label>
        <Input
          id="damage-date"
          type="date"
          value={entryDate}
          max={maxDate}
          onChange={(event) => onEntryDateChange(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="damage-reference">Reference</Label>
        <Input
          id="damage-reference"
          value={reference}
          maxLength={200}
          onChange={(event) => onReferenceChange(event.target.value)}
          placeholder="Short description"
        />
      </div>
    </div>
  );
}

export type DamagePickerOption = {
  key: string;
  productCode: string | null;
  productName: string;
  variantLabel: string;
  /** Batch, carton or brand line under the name. */
  detail?: string | null;
  availableText: string;
};

/** Search-only product picker that opens over the table. */
export function DamageProductPicker({
  open,
  onOpenChange,
  search,
  onSearchChange,
  loading,
  error,
  options,
  onPick,
  placeholder = "Search Product ID, name or brand",
  title = "Add product",
  description = "Search and pick the damaged product.",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  search: string;
  onSearchChange: (value: string) => void;
  loading: boolean;
  error?: string | null;
  options: DamagePickerOption[];
  onPick: (key: string) => void;
  placeholder?: string;
  title?: string;
  description?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12%] translate-y-0 gap-3 p-4 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={placeholder}
            className="pl-9"
          />
        </div>
        <div className="max-h-[50vh] overflow-y-auto rounded-md border">
          {loading ? (
            <div className="flex h-24 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </div>
          ) : error ? (
            <div className="flex h-24 items-center justify-center px-4 text-center text-sm text-destructive">
              {error}
            </div>
          ) : options.length === 0 ? (
            <div className="flex h-24 items-center justify-center text-sm text-muted-foreground">
              No product found.
            </div>
          ) : (
            <ul className="divide-y">
              {options.map((option) => (
                <li key={option.key}>
                  <button
                    type="button"
                    onClick={() => onPick(option.key)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                  >
                    <span className="w-20 shrink-0 text-xs tabular-nums text-muted-foreground">
                      {option.productCode ?? "—"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {option.productName}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[option.variantLabel, option.detail]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                      {option.availableText}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export type DamageTableRow = {
  key: string;
  productCode: string | null;
  productName: string;
  variantLabel: string;
  detail?: string | null;
  quantity: string;
  /** Shown instead of an input when the quantity is fixed (whole carton). */
  fixedQuantity?: string;
  unit: string;
  max: number;
  allowsDecimal: boolean;
};

export function isDamageQtyInvalid(row: DamageTableRow) {
  if (row.fixedQuantity) return false;
  const quantity = Number(row.quantity || 0);
  return !(quantity > 0) || quantity > row.max;
}

/** ID | Product Name | Variant | Damage Qty, plus one empty row to add. */
export function DamageItemsTable({
  rows,
  onQuantityChange,
  onRemove,
  onAdd,
  addDisabled,
  addHint,
}: {
  rows: DamageTableRow[];
  onQuantityChange: (key: string, value: string) => void;
  onRemove: (key: string) => void;
  onAdd: () => void;
  addDisabled?: boolean;
  addHint?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>
            <th
              scope="col"
              className="w-24 px-3 py-2.5 font-medium max-sm:w-16 max-sm:px-2"
            >
              ID
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium max-sm:px-2">
              Product Name
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium max-sm:px-2">
              Variant
            </th>
            <th
              scope="col"
              className="w-32 px-3 py-2.5 font-medium max-sm:w-20 max-sm:px-2"
            >
              Damage Qty
            </th>
            <th scope="col" className="w-10 px-1 py-2.5">
              <span className="sr-only">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const invalid = isDamageQtyInvalid(row);
            return (
              <tr
                key={row.key}
                className={cn(
                  "border-t align-top",
                  invalid && row.quantity !== "" && "bg-destructive/5",
                )}
              >
                <td className="px-3 py-2.5 text-xs tabular-nums text-muted-foreground max-sm:px-2 max-sm:text-[11px]">
                  {row.productCode ?? "—"}
                </td>
                <td className="px-3 py-2.5 max-sm:px-2">
                  <span className="font-medium max-sm:text-xs">
                    {row.productName}
                  </span>
                  {row.detail ? (
                    <span className="block text-xs text-muted-foreground">
                      {row.detail}
                    </span>
                  ) : null}
                </td>
                <td className="px-3 py-2.5 text-muted-foreground max-sm:px-2 max-sm:text-xs">
                  {row.variantLabel}
                </td>
                <td className="px-3 py-2 max-sm:px-2">
                  {row.fixedQuantity ? (
                    <span className="font-medium tabular-nums">
                      {row.fixedQuantity}
                    </span>
                  ) : (
                    <>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={row.max}
                        step={row.allowsDecimal ? "0.01" : "1"}
                        value={row.quantity}
                        onChange={(event) =>
                          onQuantityChange(row.key, event.target.value)
                        }
                        placeholder="0"
                        aria-label={`Damage quantity for ${row.productName}`}
                        className={cn(
                          "h-8 w-24 tabular-nums max-sm:w-16",
                          invalid &&
                            row.quantity !== "" &&
                            "border-destructive",
                        )}
                      />
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        of {formatDamageQty(row.max)} {row.unit}
                      </span>
                    </>
                  )}
                </td>
                <td className="px-1 py-2 text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    onClick={() => onRemove(row.key)}
                    aria-label={`Remove ${row.productName}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </td>
              </tr>
            );
          })}
          <tr className="border-t">
            <td colSpan={5} className="p-0">
              <button
                type="button"
                onClick={onAdd}
                disabled={addDisabled}
                className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm font-medium text-primary hover:bg-muted/40 disabled:cursor-not-allowed disabled:text-muted-foreground disabled:hover:bg-transparent"
              >
                <Plus className="size-4" />
                {addDisabled && addHint ? addHint : "Add product"}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
