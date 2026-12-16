"use client";

import { ArrowLeftIcon, Loader2Icon, SaveIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  DamageInfoRow,
  DamageItemsTable,
  type DamagePickerOption,
  DamageProductPicker,
  type DamageTableRow,
  type DamageType,
  formatDamageQty,
  isDamageQtyInvalid,
} from "@/components/features/damage/damage-entry-parts";
import ImageUploader from "@/components/ImageUploader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useCreateDamageEntry,
  useSearchShopVariantsForAdjustment,
} from "@/hooks/use-shop-owner-api";
import { BackLink } from "@/components/navigation/back-link";

type ShopVariant = {
  inventoryId: number;
  variantId: number;
  productCode: string | null;
  productName: string;
  brandName: string | null;
  unitLabel: string;
  quantityUnit: string;
  availableQty: number;
};

type SelectedItem = ShopVariant & { qty: string };

function localDate() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

/**
 * Retailer damage entry (client review, 2026-11-28): damage type, date and
 * reference on one line; products added from a search modal into a table of
 * ID | Product Name | Variant | Damage Qty; photo and details below. The
 * retailer has no entry mode.
 */
export default function CreateDamageEntryPage() {
  const router = useRouter();

  const [damageType, setDamageType] = useState<DamageType | null>(null);
  const [entryDate, setEntryDate] = useState(localDate);
  const [reference, setReference] = useState("");
  const [details, setDetails] = useState("");
  const [proofImages, setProofImages] = useState<string[]>([]);
  const [selectedItems, setSelectedItems] = useState<SelectedItem[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [search]);

  const { data: searchData, isLoading: searchLoading } =
    useSearchShopVariantsForAdjustment(debouncedSearch || undefined);
  const allVariants = ((searchData as { variants?: ShopVariant[] } | undefined)
    ?.variants ?? []) as ShopVariant[];
  const pickable = allVariants.filter(
    (variant) =>
      variant.availableQty > 0 &&
      !selectedItems.some((item) => item.inventoryId === variant.inventoryId),
  );

  const createMutation = useCreateDamageEntry();

  // Opened from Expired Products (?type=expired&q=<product>&items=<variantId>:<qty>,…):
  // set the type, find the product and add its expired batches.
  const prefill = useRef<{
    items: Map<number, number>;
    applied: boolean;
  } | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("type") === "expired") setDamageType("expired");
    const note = params.get("note");
    if (note) setReference(note.slice(0, 200));
    const query = params.get("q");
    if (query) {
      setSearch(query);
      setDebouncedSearch(query);
    }
    const items = new Map<number, number>();
    for (const part of (params.get("items") ?? "").split(",")) {
      const [variantId, qty] = part.split(":").map(Number);
      if (variantId && qty && qty > 0) items.set(variantId, qty);
    }
    if (items.size > 0) prefill.current = { items, applied: false };
  }, []);
  useEffect(() => {
    const pending = prefill.current;
    if (!pending || pending.applied || allVariants.length === 0) return;
    const matches = allVariants.filter((variant) =>
      pending.items.has(variant.variantId),
    );
    if (matches.length === 0) return;
    pending.applied = true;
    setSelectedItems((current) => [
      ...current,
      ...matches
        .filter(
          (variant) =>
            !current.some((item) => item.inventoryId === variant.inventoryId),
        )
        .map((variant) => ({
          ...variant,
          qty: String(
            Math.min(
              pending.items.get(variant.variantId) ?? 0,
              variant.availableQty,
            ),
          ),
        })),
    ]);
    setSearch("");
  }, [allVariants]);

  const pickerOptions: DamagePickerOption[] = pickable.map((variant) => ({
    key: String(variant.inventoryId),
    productCode: variant.productCode,
    productName: variant.productName,
    variantLabel: variant.unitLabel,
    detail: variant.brandName,
    availableText: `${formatDamageQty(variant.availableQty)} in stock`,
  }));

  const pick = (key: string) => {
    const variant = pickable.find((item) => String(item.inventoryId) === key);
    if (!variant) return;
    setSelectedItems((current) => [...current, { ...variant, qty: "" }]);
    setPickerOpen(false);
    setSearch("");
  };

  const rows: DamageTableRow[] = selectedItems.map((item) => ({
    key: String(item.inventoryId),
    productCode: item.productCode,
    productName: item.productName,
    variantLabel: item.unitLabel,
    quantity: item.qty,
    unit: item.quantityUnit,
    max: item.availableQty,
    allowsDecimal: false,
  }));

  const canSubmit =
    damageType !== null &&
    rows.length > 0 &&
    rows.every((row) => !isDamageQtyInvalid(row)) &&
    !createMutation.isPending;

  const handleSubmit = () => {
    if (!canSubmit || !damageType) return;
    createMutation.mutate(
      {
        damageType,
        description:
          [reference.trim(), details.trim()].filter(Boolean).join("\n") ||
          undefined,
        proofImages,
        entryDate,
        items: selectedItems.map((item) => ({
          inventoryId: item.inventoryId,
          qty: Number.parseInt(item.qty, 10),
        })),
      },
      {
        onSuccess: (result: { message?: string }) => {
          toast.success(result.message || "Damage entry recorded");
          // Back to the damage list, not the entry (client, 2026-11-28).
          router.push("/dashboard/damage");
        },
        onError: (err: { message?: string }) => {
          toast.error(err?.message || "Failed to create damage entry");
        },
      },
    );
  };

  return (
    <div className="max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm" className="gap-1">
          <BackLink href="/dashboard/damage">
            <ArrowLeftIcon size={16} />
            Back
          </BackLink>
        </Button>
        <div>
          <h1 className="text-xl font-bold">Add Damage Entry</h1>
          <p className="text-sm text-muted-foreground">
            Record damaged, expired or lost products
          </p>
        </div>
      </div>

      <section className="space-y-5 rounded-lg border bg-card p-4 sm:p-5">
        <DamageInfoRow
          damageType={damageType}
          onDamageTypeChange={setDamageType}
          entryDate={entryDate}
          onEntryDateChange={setEntryDate}
          reference={reference}
          onReferenceChange={setReference}
          maxDate={localDate()}
        />

        <DamageItemsTable
          rows={rows}
          onQuantityChange={(key, value) =>
            setSelectedItems((current) =>
              current.map((item) =>
                String(item.inventoryId) === key
                  ? { ...item, qty: value }
                  : item,
              ),
            )
          }
          onRemove={(key) =>
            setSelectedItems((current) =>
              current.filter((item) => String(item.inventoryId) !== key),
            )
          }
          onAdd={() => setPickerOpen(true)}
        />
      </section>

      <section className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2 sm:p-5">
        <div className="space-y-1.5">
          <Label>Photo (optional)</Label>
          <ImageUploader
            value={proofImages[0] || ""}
            onChange={(url) => setProofImages(url ? [url] : [])}
            folder="damage-proof"
            maxSizeMB={5}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="damage-details">Details (optional)</Label>
          <Textarea
            id="damage-details"
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="Cause, location or handling…"
            className="min-h-32 resize-none text-sm"
          />
        </div>
      </section>

      <div className="flex items-center justify-between gap-3 rounded-lg border bg-card p-4">
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link href="/dashboard/damage">
            <XIcon size={14} />
            Cancel
          </Link>
        </Button>
        <Button
          size="sm"
          variant="destructive"
          className="gap-1.5"
          disabled={!canSubmit}
          onClick={handleSubmit}
        >
          {createMutation.isPending ? (
            <Loader2Icon size={14} className="animate-spin" />
          ) : (
            <SaveIcon size={14} />
          )}
          Submit Damage Entry
        </Button>
      </div>

      <DamageProductPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        search={search}
        onSearchChange={setSearch}
        loading={searchLoading}
        options={pickerOptions}
        onPick={pick}
      />
    </div>
  );
}
