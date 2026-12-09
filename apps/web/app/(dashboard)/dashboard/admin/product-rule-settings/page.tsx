"use client";

import {
  DELIVERY_CHARGE_BASES,
  type DeliveryChargeBasis,
  INVENTORY_UNIT_EXAMPLES,
  LOOSE_UNIT_EXAMPLES,
  MINIMUM_ORDER_BASES,
  type MinimumOrderBasis,
} from "@bikalpo-project/db/inventory-rules";
import {
  INVENTORY_UNITS,
  LOOSE_UNITS,
} from "@bikalpo-project/db/product-client-options";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, X } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ADMIN_BASE } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

/** One type's column, in the shape the client's rules table uses. */
type TypeRules = {
  productTypeId: number;
  variantAttributes: string[];
  emptyReturn: boolean;
  expiryTracking: boolean;
  inventoryUnits: string[];
  looseUnits: string[];
  minimumOrderBasis: MinimumOrderBasis[];
  conversion: boolean;
  deliveryChargeBasis: DeliveryChargeBasis;
};

type ProductTypeRow = {
  id: number;
  name: string;
  ruleSettings?: {
    variantAttributes?: string[];
    returnablePackAvailable?: boolean;
    expiryAvailable?: boolean;
    inventoryUnits?: string[];
    looseUnits?: string[];
    minimumOrderBasis?: string[];
    conversionAvailable?: boolean;
    deliveryChargeBasis?: string;
  } | null;
};

function rulesOf(type: ProductTypeRow): TypeRules {
  const settings = type.ruleSettings ?? {};
  return {
    productTypeId: type.id,
    variantAttributes: settings.variantAttributes ?? [],
    emptyReturn: settings.returnablePackAvailable ?? true,
    expiryTracking: settings.expiryAvailable ?? true,
    inventoryUnits: (settings.inventoryUnits ?? []).filter(
      (unit) => unit in INVENTORY_UNITS,
    ),
    looseUnits: (settings.looseUnits ?? []).filter(
      (unit) => unit in LOOSE_UNITS,
    ),
    minimumOrderBasis: (settings.minimumOrderBasis ?? ["unit"]).filter(
      (basis): basis is MinimumOrderBasis => basis in MINIMUM_ORDER_BASES,
    ),
    conversion: settings.conversionAvailable ?? true,
    deliveryChargeBasis:
      settings.deliveryChargeBasis === "order" ? "order" : "inventory",
  };
}

const sameRules = (a: TypeRules, b: TypeRules) =>
  JSON.stringify(a) === JSON.stringify(b);

const unitName = (label: string) => label.replace(/\s*\([^)]*\)$/, "");

/**
 * Admin Inventory Rules, laid out as the client's table: each product type
 * is a column and each rule a row. A rule turned OFF for a type can't be
 * turned on in that type's products; ON leaves it to the seller.
 */
export default function InventoryRulesPage() {
  const queryClient = useQueryClient();
  const typesQuery = useQuery(
    orpc.adminProductType.getAll.queryOptions({ input: {} }),
  );
  const attributesQuery = useQuery(orpc.variantAttribute.list.queryOptions());
  const types = useMemo(
    () => (typesQuery.data?.types ?? []) as ProductTypeRow[],
    [typesQuery.data],
  );
  const saved = useMemo(
    () => new Map(types.map((type) => [type.id, rulesOf(type)])),
    [types],
  );
  const [drafts, setDrafts] = useState<Record<number, TypeRules>>({});
  useEffect(() => {
    setDrafts(Object.fromEntries(saved));
  }, [saved]);

  const changedIds = types
    .filter((type) => {
      const draft = drafts[type.id];
      const original = saved.get(type.id);
      return draft && original && !sameRules(draft, original);
    })
    .map((type) => type.id);

  const saveMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      for (const id of ids) {
        const draft = drafts[id];
        // Unit codes were filtered to known ones in rulesOf.
        if (draft) {
          await orpc.adminProductType.updateInventoryRules.call(
            draft as Parameters<
              typeof orpc.adminProductType.updateInventoryRules.call
            >[0],
          );
        }
      }
      return ids.length;
    },
    onSuccess: async (count) => {
      toast.success(count === 1 ? "Rules saved" : `${count} types saved`);
      await queryClient.invalidateQueries({ queryKey: ["adminProductType"] });
      await queryClient.invalidateQueries({
        queryKey: orpc.adminProductType.getAll.queryKey({ input: {} }),
      });
    },
    onError: (error) => {
      toast.error(error.message || "The rules could not be saved");
    },
  });

  const patch = (id: number, next: Partial<TypeRules>) =>
    setDrafts((current) => {
      const draft = current[id];
      return draft ? { ...current, [id]: { ...draft, ...next } } : current;
    });

  const attributeNames = (
    (attributesQuery.data ?? []) as Array<{ name: string }>
  ).map((attribute) => attribute.name);

  const rows: Array<{
    label: string;
    help?: string;
    cell: (rules: TypeRules) => ReactNode;
  }> = [
    {
      label: "Variant List",
      help: "Variants a product of this type can use. The first two are its Variant Attributes.",
      cell: (rules) => (
        <ChipList
          values={rules.variantAttributes}
          labelOf={(name) => name}
          emptyText="Any"
          options={attributeNames.filter(
            (name) =>
              !rules.variantAttributes.some(
                (chosen) => chosen.toLowerCase() === name.toLowerCase(),
              ),
          )}
          optionLabel={(name) => name}
          onChange={(variantAttributes) =>
            patch(rules.productTypeId, { variantAttributes })
          }
          ordered
        />
      ),
    },
    {
      label: "Empty Return",
      cell: (rules) => (
        <OnOff
          checked={rules.emptyReturn}
          onChange={(emptyReturn) =>
            patch(rules.productTypeId, { emptyReturn })
          }
        />
      ),
    },
    {
      label: "Expiry Tracking",
      cell: (rules) => (
        <OnOff
          checked={rules.expiryTracking}
          onChange={(expiryTracking) =>
            patch(rules.productTypeId, { expiryTracking })
          }
        />
      ),
    },
    {
      label: "Inventory Count",
      help: "Units the stock is counted in.",
      cell: (rules) => (
        <ChipList
          values={rules.inventoryUnits}
          labelOf={(code) =>
            unitName(INVENTORY_UNITS[code as keyof typeof INVENTORY_UNITS])
          }
          emptyText="Any"
          options={Object.keys(INVENTORY_UNITS).filter(
            (code) => !rules.inventoryUnits.includes(code),
          )}
          optionLabel={(code) =>
            INVENTORY_UNITS[code as keyof typeof INVENTORY_UNITS]
          }
          optionHint={(code) =>
            INVENTORY_UNIT_EXAMPLES[code as keyof typeof INVENTORY_UNITS]
          }
          onChange={(inventoryUnits) =>
            patch(rules.productTypeId, { inventoryUnits })
          }
        />
      ),
    },
    {
      label: "Loose Inventory",
      help: "Leave empty when the type is not sold loose.",
      cell: (rules) => (
        <ChipList
          values={rules.looseUnits}
          labelOf={(code) =>
            unitName(LOOSE_UNITS[code as keyof typeof LOOSE_UNITS])
          }
          emptyText="Off"
          options={Object.keys(LOOSE_UNITS).filter(
            (code) => !rules.looseUnits.includes(code),
          )}
          optionLabel={(code) => LOOSE_UNITS[code as keyof typeof LOOSE_UNITS]}
          optionHint={(code) =>
            LOOSE_UNIT_EXAMPLES[code as keyof typeof LOOSE_UNITS]
          }
          onChange={(looseUnits) => patch(rules.productTypeId, { looseUnits })}
        />
      ),
    },
    {
      label: "Minimum Order",
      help: "None ticked: no minimum order.",
      cell: (rules) => (
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {(Object.keys(MINIMUM_ORDER_BASES) as MinimumOrderBasis[]).map(
            (basis) => (
              // biome-ignore lint/a11y/noLabelWithoutControl: Checkbox is the control.
              <label
                key={basis}
                className="flex cursor-pointer items-center gap-2 text-sm"
              >
                <Checkbox
                  checked={rules.minimumOrderBasis.includes(basis)}
                  onCheckedChange={(checked) =>
                    patch(rules.productTypeId, {
                      minimumOrderBasis: (
                        Object.keys(MINIMUM_ORDER_BASES) as MinimumOrderBasis[]
                      ).filter((code) =>
                        code === basis
                          ? checked === true
                          : rules.minimumOrderBasis.includes(code),
                      ),
                    })
                  }
                />
                {MINIMUM_ORDER_BASES[basis]}
              </label>
            ),
          )}
        </div>
      ),
    },
    {
      label: "Conversion",
      cell: (rules) => (
        <OnOff
          checked={rules.conversion}
          onChange={(conversion) => patch(rules.productTypeId, { conversion })}
        />
      ),
    },
    {
      label: "Delivery Charge",
      help: "Inventory: counted from what is ordered. Order: once per order.",
      cell: (rules) => (
        <div
          role="radiogroup"
          aria-label="Delivery Charge"
          className="inline-flex rounded-md border p-0.5"
        >
          {(Object.keys(DELIVERY_CHARGE_BASES) as DeliveryChargeBasis[]).map(
            (basis) => (
              <button
                key={basis}
                type="button"
                role="radio"
                aria-checked={rules.deliveryChargeBasis === basis}
                onClick={() =>
                  patch(rules.productTypeId, { deliveryChargeBasis: basis })
                }
                className={cn(
                  "rounded px-2.5 py-1 text-xs font-medium transition-colors",
                  rules.deliveryChargeBasis === basis
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {DELIVERY_CHARGE_BASES[basis]}
              </button>
            ),
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Inventory Rules
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Rules for each product type. A rule that is OFF here stays off in
            that type&apos;s products. When it is ON, the seller turns it on or
            off for each product.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href={`${ADMIN_BASE}/variant-attributes`}>
              Variant Attributes
            </Link>
          </Button>
          {changedIds.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={saveMutation.isPending}
              onClick={() => setDrafts(Object.fromEntries(saved))}
            >
              Discard
            </Button>
          )}
          <Button
            size="sm"
            disabled={changedIds.length === 0 || saveMutation.isPending}
            onClick={() => saveMutation.mutate(changedIds)}
          >
            {saveMutation.isPending && (
              <Loader2 className="size-4 animate-spin" />
            )}
            {changedIds.length > 1
              ? `Save ${changedIds.length} types`
              : "Save"}
          </Button>
        </div>
      </div>

      {typesQuery.isLoading ? (
        <Skeleton className="h-[480px] w-full rounded-lg" />
      ) : typesQuery.isError ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          The rules could not be loaded.
        </p>
      ) : types.length === 0 ? (
        <p className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
          No product types yet.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted/50">
                <th
                  scope="col"
                  className="sticky left-0 z-10 w-36 min-w-36 border-b border-r bg-muted px-3 py-2.5 text-left font-medium sm:w-48 sm:min-w-48"
                >
                  Rules
                </th>
                {types.map((type) => (
                  <th
                    key={type.id}
                    scope="col"
                    className="min-w-52 border-b px-3 py-2.5 text-left font-medium"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {type.name}
                      {changedIds.includes(type.id) && (
                        <span
                          className="size-1.5 rounded-full bg-amber-500"
                          title="Not saved"
                        />
                      )}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-b last:border-b-0">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 border-r bg-background px-3 py-3 text-left align-top font-medium"
                  >
                    {row.label}
                    {row.help && (
                      <p className="mt-0.5 hidden text-xs font-normal leading-snug text-muted-foreground sm:block">
                        {row.help}
                      </p>
                    )}
                  </th>
                  {types.map((type) => {
                    const rules = drafts[type.id];
                    return (
                      <td key={type.id} className="px-3 py-3 align-top">
                        {rules ? row.cell(rules) : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function OnOff({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: Switch is the control.
    <label className="inline-flex cursor-pointer items-center gap-2">
      <Switch checked={checked} onCheckedChange={onChange} />
      <span
        className={cn(
          "w-7 text-xs font-medium",
          checked ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {checked ? "ON" : "OFF"}
      </span>
    </label>
  );
}

/** Chosen values as removable chips, with "+ Add" for the rest. */
function ChipList({
  values,
  labelOf,
  emptyText,
  options,
  optionLabel,
  optionHint,
  onChange,
  ordered = false,
}: {
  values: string[];
  labelOf: (value: string) => string;
  emptyText: string;
  options: string[];
  optionLabel: (value: string) => string;
  optionHint?: (value: string) => string | undefined;
  onChange: (values: string[]) => void;
  /** Shows 1, 2… before each chip: the order is the attribute order. */
  ordered?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {values.length === 0 && (
        <span className="text-xs text-muted-foreground">{emptyText}</span>
      )}
      {values.map((value, index) => (
        <span
          key={value}
          className="inline-flex h-7 items-center gap-1 rounded-md border bg-muted/40 pl-2 pr-1 text-xs"
        >
          {ordered && (
            <span className="tabular-nums text-muted-foreground">
              {index + 1}.
            </span>
          )}
          {labelOf(value)}
          <button
            type="button"
            aria-label={`Remove ${labelOf(value)}`}
            onClick={() => onChange(values.filter((item) => item !== value))}
            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      {options.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
            >
              <Plus className="size-3" />
              Add
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-72 w-56 overflow-y-auto">
            {options.map((option) => (
              <DropdownMenuItem
                key={option}
                onSelect={() => onChange([...values, option])}
                className="flex flex-col items-start gap-0"
              >
                <span>{optionLabel(option)}</span>
                {optionHint?.(option) && (
                  <span className="text-[11px] opacity-70">
                    {optionHint(option)}
                  </span>
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
