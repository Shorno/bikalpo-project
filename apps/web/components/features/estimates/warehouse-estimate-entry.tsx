"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  FileUp,
  Loader2,
  MapPin,
  Minus,
  Phone,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  type DamagePickerOption,
  DamageProductPicker,
} from "@/components/features/damage/damage-entry-parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { fileToDataUrl } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";
import { client, orpc } from "@/utils/orpc";
import { BackLink } from "@/components/navigation/back-link";

const BASE = "/warehouse/dashboard/estimates";
const APPROVAL_DISCOUNT_PERCENT = 5;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

type SaleMode = "new" | "exchange";
type DiscountType = "percent" | "amount";

type Customer = Awaited<
  ReturnType<typeof client.warehouseEstimate.getEstimateCustomers>
>["customers"][number];
type CatalogProduct = Awaited<
  ReturnType<typeof client.warehouseEstimate.getEstimateCatalog>
>["products"][number];

/** What a row shows about its product, from the catalog or the saved line. */
type RowProduct = {
  variantId: number;
  label: string;
  size: string | null;
  isLpg: boolean;
  exchangeAllowed: boolean;
  newPrice: number;
  exchangePrice: number | null;
  productCode: string | null;
  exchangeProductCode: string | null;
  /** Null when the product is no longer in stock. */
  availableQty: number | null;
};

type Row = {
  id: string;
  variantId: number | null;
  mode: SaleMode;
  quantity: string;
  /** The saved line, used while the product is not in today's stock. */
  saved?: RowProduct;
};

export type EstimateForEntry = {
  id: number;
  estimateNumber: string;
  customerId: string;
  status: string;
  createdAt: string | Date;
  discount: string | number;
  discountPercent: string | number;
  discountType?: DiscountType | null;
  vat?: string | number | null;
  notes?: string | null;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  items: Array<{
    variantId?: number | null;
    productName: string;
    productLabel?: string | null;
    variantSize?: string | null;
    productCode?: string | null;
    saleType?: string | null;
    cylinderSaleMode?: SaleMode | null;
    quantity: number;
    unitPrice: string | number;
    newUnitPrice?: string | number | null;
  }>;
};

const toAmount = (value: string) => {
  const parsed = Number.parseFloat(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};
const money = (value: number) =>
  `৳${value.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
const newRow = (): Row => ({
  id: crypto.randomUUID(),
  variantId: null,
  mode: "new",
  quantity: "1",
});
const formatDate = (value: Date) =>
  value.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function customerName(customer: Customer) {
  return (
    customer.displayName ||
    customer.shopName ||
    customer.warehouseName ||
    customer.contactName ||
    "Customer"
  );
}

function fromCatalog(product: CatalogProduct): RowProduct {
  return {
    variantId: product.variantId,
    label: product.productLabel || product.productName,
    size: product.sizeLabel ?? product.variantLabel ?? null,
    isLpg: product.isLpg,
    exchangeAllowed: product.exchangeAllowed,
    newPrice: product.newPrice,
    exchangePrice: product.exchangePrice,
    productCode: product.productCode ?? null,
    exchangeProductCode: product.exchangeProductCode ?? null,
    availableQty: product.availableQty,
  };
}

function rowsFromEstimate(estimate: EstimateForEntry): Row[] {
  const rows = estimate.items
    .filter((item) => item.variantId != null)
    .map((item) => {
      const mode: SaleMode =
        item.cylinderSaleMode === "exchange" ? "exchange" : "new";
      const unitPrice = Number(item.unitPrice);
      return {
        id: crypto.randomUUID(),
        variantId: item.variantId as number,
        mode,
        quantity: String(item.quantity),
        saved: {
          variantId: item.variantId as number,
          label: item.productLabel || item.productName,
          size: item.variantSize ?? null,
          isLpg: item.saleType != null,
          exchangeAllowed: mode === "exchange",
          newPrice: Number(item.newUnitPrice ?? unitPrice),
          exchangePrice: mode === "exchange" ? unitPrice : null,
          productCode: mode === "new" ? (item.productCode ?? null) : null,
          exchangeProductCode:
            mode === "exchange" ? (item.productCode ?? null) : null,
          availableQty: null,
        },
      };
    });
  return rows.length > 0 ? rows : [newRow()];
}

/**
 * Create / Edit Estimate for the wholesaler (client 2026-12-14, Rony's
 * estimate document): the Add Stock layout. Payee first, with location, due
 * and alerts; ID No and Date are automatic; Item Entry rows with New /
 * Exchange for LPG; Attachment, Note and the totals; Save Draft or Confirm.
 * The Rate comes from the price list (an edited rate would be a discount
 * that skips the 5% approval), and the discount is entered only at the
 * bottom, as a % or Taka, and mirrored read-only at the top.
 */
export function WarehouseEstimateEntry({
  estimate,
  preselectedCustomerId,
}: {
  estimate?: EstimateForEntry;
  preselectedCustomerId?: string | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const attachmentInput = useRef<HTMLInputElement>(null);
  const isEdit = !!estimate;

  const { data: customerData, isLoading: customersLoading } = useQuery({
    queryKey: ["warehouse-estimate-entry", "customers"],
    queryFn: () => client.warehouseEstimate.getEstimateCustomers(),
  });
  // The whole stock list once; the picker searches it here.
  const { data: catalogData, isLoading: catalogLoading } = useQuery({
    queryKey: ["warehouse-estimate-entry", "catalog"],
    queryFn: () => client.warehouseEstimate.getEstimateCatalog({}),
  });
  const customers = customerData?.customers ?? [];
  const catalog = catalogData?.products ?? [];
  const catalogByVariant = useMemo(
    () => new Map(catalog.map((product) => [product.variantId, product])),
    [catalog],
  );

  const [customerId, setCustomerId] = useState(
    estimate?.customerId ?? preselectedCustomerId ?? "",
  );
  const [rows, setRows] = useState<Row[]>(() =>
    estimate ? rowsFromEstimate(estimate) : [newRow()],
  );
  const [discountType, setDiscountType] = useState<DiscountType>(
    estimate?.discountType ?? "percent",
  );
  const [discountValue, setDiscountValue] = useState(() => {
    if (!estimate) return "0";
    const value =
      (estimate.discountType ?? "percent") === "amount"
        ? Number(estimate.discount)
        : Number(estimate.discountPercent);
    return String(value || 0);
  });
  const [vat, setVat] = useState(String(Number(estimate?.vat ?? 0) || 0));
  const [note, setNote] = useState(estimate?.notes ?? "");
  const [attachment, setAttachment] = useState<{
    name: string;
    url: string;
  } | null>(
    estimate?.attachmentUrl
      ? {
          name: estimate.attachmentName || "Attachment",
          url: estimate.attachmentUrl,
        }
      : null,
  );
  const [uploading, setUploading] = useState(false);
  const [pickerRowId, setPickerRowId] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState("");

  const productFor = (row: Row): RowProduct | null => {
    if (row.variantId == null) return null;
    const product = catalogByVariant.get(row.variantId);
    return product ? fromCatalog(product) : (row.saved ?? null);
  };
  const rateFor = (row: Row, product: RowProduct | null) =>
    !product
      ? 0
      : row.mode === "exchange" && product.exchangePrice != null
        ? product.exchangePrice
        : product.newPrice;

  const subtotal = rows.reduce(
    (sum, row) => sum + rateFor(row, productFor(row)) * toAmount(row.quantity),
    0,
  );
  // Same rule as the server (helpers/estimate-pricing.ts).
  const rawDiscount = Math.max(0, toAmount(discountValue));
  const discountAmount =
    discountType === "amount"
      ? Math.min(rawDiscount, subtotal)
      : (subtotal * Math.min(rawDiscount, 100)) / 100;
  const discountPercent =
    discountType === "amount"
      ? subtotal > 0
        ? (discountAmount / subtotal) * 100
        : 0
      : Math.min(rawDiscount, 100);
  const vatAmount = Math.max(0, toAmount(vat));
  const total = Math.max(0, subtotal - discountAmount + vatAmount);
  const needsApproval =
    Math.round(discountPercent * 100) / 100 > APPROVAL_DISCOUNT_PERCENT;

  const selectedCustomer = customers.find(
    (customer) => customer.id === customerId,
  );
  const canSaveDraft = !isEdit || estimate.status === "draft";

  const updateRow = (id: string, patch: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );

  const search = productSearch.trim().toLowerCase();
  const pickerOptions: DamagePickerOption[] = catalog
    .filter((product) => {
      if (!search) return true;
      return [
        product.productCode,
        product.exchangeProductCode,
        product.productLabel,
        product.name,
        product.brandName,
        product.sku,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(search);
    })
    .slice(0, 100)
    .map((product) => ({
      key: String(product.variantId),
      productCode: product.productCode ?? null,
      productName: product.productLabel || product.productName,
      variantLabel: product.sizeLabel || product.variantLabel,
      detail: product.exchangeAllowed
        ? `New ${money(product.newPrice)} · Exchange ${money(product.exchangePrice ?? product.newPrice)}`
        : money(product.newPrice),
      availableText: `Stock ${product.availableQty}`,
    }));

  const pickProduct = (key: string) => {
    if (!pickerRowId) return;
    updateRow(pickerRowId, {
      variantId: Number(key),
      mode: "new",
      saved: undefined,
    });
    setPickerRowId(null);
    setProductSearch("");
  };

  const uploadAttachment = async (file?: File) => {
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error("Attachment must be 10 MB or smaller");
      return;
    }
    setUploading(true);
    try {
      const result = await client.cloudinary.uploadDocument({
        file: await fileToDataUrl(file),
        folder: "estimates",
      });
      if (!result.success) {
        throw new Error(result.error || "Attachment upload failed");
      }
      setAttachment({ name: file.name, url: result.url });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Attachment upload failed",
      );
    } finally {
      setUploading(false);
      if (attachmentInput.current) attachmentInput.current.value = "";
    }
  };

  const buildInput = (asDraft: boolean) => {
    if (!customerId) throw new Error("Select the payee");
    const filled = rows.filter(
      (row) => row.variantId != null && toAmount(row.quantity) > 0,
    );
    if (filled.length === 0) throw new Error("Add at least one product");
    const items = filled.map((row) => {
      const quantity = toAmount(row.quantity);
      if (!Number.isInteger(quantity)) {
        throw new Error("Quantity must be a whole number");
      }
      return {
        variantId: row.variantId as number,
        quantity,
        cylinderSaleMode: row.mode,
      };
    });
    return {
      items,
      discountType,
      discountPercent: discountType === "percent" ? discountPercent : 0,
      discountAmount: discountType === "amount" ? discountAmount : undefined,
      vat: vatAmount,
      notes: note.trim() || null,
      attachmentUrl: attachment?.url ?? null,
      attachmentName: attachment?.name ?? null,
      asDraft,
    };
  };

  const save = useMutation({
    mutationFn: async (asDraft: boolean) => {
      const input = buildInput(asDraft);
      if (estimate) {
        await client.warehouseEstimate.updateEstimate({
          ...input,
          id: estimate.id,
          customerId,
        });
        return { id: estimate.id, asDraft };
      }
      const result = await client.warehouseEstimate.createEstimate({
        ...input,
        customerIds: [customerId],
      });
      return { id: result.estimateIds[0], asDraft };
    },
    onSuccess: async ({ id, asDraft }) => {
      await queryClient.invalidateQueries({
        queryKey: orpc.warehouseEstimate.key(),
      });
      toast.success(
        asDraft
          ? "Estimate saved as a draft"
          : needsApproval
            ? "Estimate saved. The discount is above 5%, so it waits in Pending for approval"
            : "Estimate confirmed and sent to the customer",
      );
      router.push(id ? `${BASE}/${id}` : BASE);
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Could not save the estimate",
      );
    },
  });
  const busy = save.isPending || uploading;

  const actions = (
    <>
      <Button asChild variant="outline">
        <Link href={isEdit ? `${BASE}/${estimate.id}` : BASE}>
          <X /> Cancel
        </Link>
      </Button>
      {canSaveDraft && (
        <Button
          disabled={busy}
          onClick={() => save.mutate(true)}
          variant="outline"
        >
          <Save /> Save Draft
        </Button>
      )}
      <Button disabled={busy} onClick={() => save.mutate(false)}>
        {save.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
        {needsApproval ? "Confirm for Approval" : "Confirm"}
      </Button>
    </>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Button asChild variant="ghost" size="icon" className="shrink-0">
            <BackLink href={isEdit ? `${BASE}/${estimate.id}` : BASE}>
              <ArrowLeft className="h-5 w-5" />
              <span className="sr-only">Back</span>
            </BackLink>
          </Button>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              {isEdit ? `Edit ${estimate.estimateNumber}` : "Create Estimate"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              A discount above 5% waits in Pending until it is approved.
            </p>
          </div>
        </div>
        <div className="hidden items-center gap-2 sm:flex">{actions}</div>
      </div>

      <section className="space-y-4 border-b pb-6">
        <div className="flex items-baseline justify-end gap-2">
          <span className="text-xs font-semibold uppercase text-muted-foreground">
            Amount
          </span>
          <span className="text-2xl font-bold tabular-nums">
            {money(total)}
          </span>
        </div>

        {/* Two to a row on a phone too, per the client's mobile document
            (2026-12-18): Name + ID / Bill No, then Discount + Date. */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <Field
            htmlFor="payee"
            label={
              <>
                <span className="md:hidden">Name *</span>
                <span className="hidden md:inline">Payee Name *</span>
              </>
            }
          >
            <PayeeSelect
              customers={customers}
              loading={customersLoading}
              value={customerId}
              onChange={setCustomerId}
            />
          </Field>
          <Field
            htmlFor="estimate-id"
            label={
              <>
                <span className="md:hidden">ID / Bill No</span>
                <span className="hidden md:inline">ID No</span>
              </>
            }
          >
            <Input
              id="estimate-id"
              disabled
              value={estimate?.estimateNumber ?? ""}
              placeholder="Automatic"
            />
          </Field>
          <Field label="Discount">
            <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto]">
              <Select disabled>
                <SelectTrigger className="w-full" aria-label="Select offer">
                  <SelectValue placeholder="Select Offer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No offers</SelectItem>
                </SelectContent>
              </Select>
              <div
                className="flex h-9 items-center justify-end whitespace-nowrap rounded-md border bg-muted/40 px-2 text-xs tabular-nums md:min-w-36 md:px-3 md:text-sm"
                title="Enter the discount at the bottom"
              >
                {money(discountAmount)}
                <span className="ml-1 text-muted-foreground">
                  ({discountPercent.toFixed(2)}%)
                </span>
              </div>
            </div>
          </Field>
          <Field htmlFor="estimate-date" label="Date *">
            <Input
              id="estimate-date"
              disabled
              value={formatDate(
                estimate ? new Date(estimate.createdAt) : new Date(),
              )}
            />
          </Field>
        </div>

        {selectedCustomer ? <CustomerCard customer={selectedCustomer} /> : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Item Entry</h2>

        <div className="hidden overflow-x-auto rounded-md border md:block">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="w-36 px-3 py-3">ID</th>
                <th className="px-3 py-3">Product Name *</th>
                <th className="w-28 px-3 py-3">Variant</th>
                <th className="w-28 px-3 py-3">Qty *</th>
                <th className="w-32 px-3 py-3 text-right">Rate *</th>
                <th className="w-12" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const product = productFor(row);
                return (
                  <tr className="border-t align-top" key={row.id}>
                    <td className="px-3 py-3 text-xs tabular-nums text-muted-foreground">
                      {lineCode(row, product) ?? "—"}
                    </td>
                    <td className="px-3 py-2">
                      <ProductCell
                        row={row}
                        product={product}
                        onPick={() => setPickerRowId(row.id)}
                        onModeChange={(mode) => updateRow(row.id, { mode })}
                      />
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">
                      {product?.size ?? "—"}
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        aria-label="Quantity"
                        className="w-24"
                        inputMode="numeric"
                        onChange={(event) =>
                          updateRow(row.id, { quantity: event.target.value })
                        }
                        value={row.quantity}
                      />
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {product ? money(rateFor(row, product)) : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <Button
                        aria-label="Remove row"
                        disabled={rows.length === 1}
                        onClick={() =>
                          setRows((current) =>
                            current.filter((item) => item.id !== row.id),
                          )
                        }
                        size="icon"
                        variant="ghost"
                      >
                        <Trash2 />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Phone, per the client's mobile document (2026-12-18): an item
            list of what is added (Product | Variant | Rate, "× 2 Cylinder"),
            then one card per item: product - type | variant | rate, the
            type with the Product ID, Empty return for an exchange, and the
            − qty + stepper; trash at the top. */}
        {rows.some((row) => productFor(row)) ? (
          <div className="overflow-hidden rounded-md border md:hidden">
            <table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[52%]" />
                <col className="w-[20%]" />
                <col className="w-[28%]" />
              </colgroup>
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Product</th>
                  <th className="px-2 py-2 font-medium">Variant</th>
                  <th className="px-3 py-2 text-right font-medium">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => {
                  const product = productFor(row);
                  if (!product) return null;
                  return (
                    <tr key={row.id}>
                      <td className="px-3 py-2 align-top">
                        <span className="block font-medium">
                          {product.label}
                          {product.isLpg ? ` - ${modeLabel(row.mode)}` : ""}
                        </span>
                        <span className="block tabular-nums text-muted-foreground">
                          {lineCode(row, product) ?? "—"}
                        </span>
                      </td>
                      <td className="px-2 py-2 align-top text-muted-foreground">
                        {product.size ?? "—"}
                      </td>
                      <td className="px-3 py-2 text-right align-top tabular-nums">
                        <span className="block">
                          {money(rateFor(row, product))}
                        </span>
                        <span className="block whitespace-nowrap text-muted-foreground">
                          × {toAmount(row.quantity) || 0}
                          {product.isLpg ? " Cylinder" : ""}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        <div className="space-y-3 md:hidden">
          {rows.map((row) => {
            const product = productFor(row);
            const quantity = Math.max(0, Math.trunc(toAmount(row.quantity)));
            const outOfStock =
              product != null &&
              (product.availableQty == null ||
                product.availableQty < Math.max(1, quantity));
            return (
              <div className="rounded-md border p-3" key={row.id}>
                <div className="flex justify-end">
                  <Button
                    aria-label="Remove row"
                    className="-mr-1 -mt-1 size-7"
                    disabled={rows.length === 1}
                    onClick={() =>
                      setRows((current) =>
                        current.filter((item) => item.id !== row.id),
                      )
                    }
                    size="icon"
                    variant="ghost"
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_3.75rem_5rem] items-start gap-2">
                  <button
                    className="flex min-h-9 min-w-0 items-center rounded-md border px-2 py-1.5 text-left text-sm hover:bg-muted/50"
                    onClick={() => setPickerRowId(row.id)}
                    type="button"
                  >
                    {product ? (
                      <span className="line-clamp-3 font-medium leading-snug">
                        {product.label}
                        {product.isLpg ? ` - ${modeLabel(row.mode)}` : ""}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-muted-foreground">
                        <Plus className="size-4" /> Select product
                      </span>
                    )}
                  </button>
                  <div className="flex h-9 items-center truncate rounded-md border px-2 text-sm text-muted-foreground">
                    {product?.size ?? "—"}
                  </div>
                  <div className="flex h-9 items-center justify-end rounded-md border px-2 text-sm tabular-nums">
                    {product ? money(rateFor(row, product)) : "—"}
                  </div>
                </div>
                {product ? (
                  <div className="mt-2 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5 pt-1 text-sm text-muted-foreground">
                      <p className="flex flex-wrap items-center gap-1.5">
                        {product.isLpg && product.exchangeAllowed ? (
                          <button
                            aria-label="Switch between New and Exchange"
                            className="rounded border px-1.5 py-0.5 text-xs font-medium text-foreground hover:bg-muted/50"
                            onClick={() =>
                              updateRow(row.id, {
                                mode: row.mode === "new" ? "exchange" : "new",
                              })
                            }
                            type="button"
                          >
                            {modeLabel(row.mode)} ⇄
                          </button>
                        ) : product.isLpg ? (
                          <span>{modeLabel(row.mode)}</span>
                        ) : null}
                        <span className="whitespace-nowrap text-xs tabular-nums">
                          [ {lineCode(row, product) ?? "—"} ]
                        </span>
                      </p>
                      {row.mode === "exchange" ? (
                        <p className="pl-3">· Empty return</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center rounded-md border">
                      <button
                        aria-label={`One less ${product.label}`}
                        className="p-2"
                        onClick={() =>
                          updateRow(row.id, {
                            quantity: String(Math.max(1, quantity - 1)),
                          })
                        }
                        type="button"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <input
                        aria-label="Quantity"
                        className="w-9 bg-transparent text-center text-sm font-semibold tabular-nums outline-none"
                        inputMode="numeric"
                        onChange={(event) =>
                          updateRow(row.id, { quantity: event.target.value })
                        }
                        value={row.quantity}
                      />
                      <button
                        aria-label={`One more ${product.label}`}
                        className="p-2"
                        onClick={() =>
                          updateRow(row.id, { quantity: String(quantity + 1) })
                        }
                        type="button"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ) : null}
                {outOfStock ? (
                  <p className="mt-1.5 text-xs text-destructive">
                    {product?.availableQty == null
                      ? "No longer in your stock"
                      : `Only ${product.availableQty} in stock`}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>

        <Button
          onClick={() => setRows((current) => [...current, newRow()])}
          variant="outline"
        >
          <Plus /> Add Row
        </Button>
      </section>

      <section className="grid gap-6 border-y py-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Attachment">
            <input
              accept="application/pdf,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) =>
                void uploadAttachment(event.target.files?.[0])
              }
              ref={attachmentInput}
              type="file"
            />
            <div className="relative">
              <button
                className="flex min-h-28 w-full flex-col items-center justify-center rounded-md border border-dashed px-3 text-center text-sm hover:bg-muted/40"
                disabled={uploading}
                onClick={() => attachmentInput.current?.click()}
                type="button"
              >
                {uploading ? (
                  <Loader2 className="mb-2 animate-spin" />
                ) : (
                  <FileUp className="mb-2" />
                )}
                <span className="max-w-full truncate font-medium">
                  {attachment?.name || "Add attachment"}
                </span>
                <span className="text-xs text-muted-foreground">
                  PDF or photo, max 10 MB
                </span>
              </button>
              {attachment ? (
                <Button
                  aria-label="Remove attachment"
                  className="absolute right-1 top-1"
                  onClick={() => setAttachment(null)}
                  size="icon"
                  variant="ghost"
                >
                  <X />
                </Button>
              ) : null}
            </div>
          </Field>
          <Field htmlFor="note" label="Note">
            <Textarea
              className="min-h-28"
              id="note"
              onChange={(event) => setNote(event.target.value)}
              value={note}
            />
          </Field>
        </div>

        <div className="space-y-3 rounded-md bg-muted/30 p-4 text-sm">
          <Total label="Subtotal" value={money(subtotal)} />
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="discount">Discount</Label>
            <div className="flex items-center gap-2">
              <div className="grid grid-cols-2 overflow-hidden rounded-md border">
                {(["percent", "amount"] as const).map((type) => (
                  <button
                    aria-label={type === "percent" ? "Percent" : "Taka"}
                    aria-pressed={discountType === type}
                    className={cn(
                      "h-9 w-9 text-sm font-medium",
                      discountType === type
                        ? "bg-primary text-primary-foreground"
                        : "bg-background",
                    )}
                    key={type}
                    onClick={() => {
                      if (type === discountType) return;
                      // Keep the same discount when switching how it is entered.
                      setDiscountValue(
                        String(
                          Math.round(
                            (type === "amount"
                              ? discountAmount
                              : discountPercent) * 100,
                          ) / 100,
                        ),
                      );
                      setDiscountType(type);
                    }}
                    type="button"
                  >
                    {type === "percent" ? "%" : "৳"}
                  </button>
                ))}
              </div>
              <Input
                className="w-28 text-right"
                id="discount"
                inputMode="decimal"
                onChange={(event) => setDiscountValue(event.target.value)}
                value={discountValue}
              />
            </div>
          </div>
          {discountAmount > 0 ? (
            <p
              className={cn(
                "text-right text-xs",
                needsApproval ? "text-amber-700" : "text-muted-foreground",
              )}
            >
              − {money(discountAmount)} ({discountPercent.toFixed(2)}%)
              {needsApproval ? " · above 5%, needs approval" : ""}
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="vat">VAT / Tax (৳)</Label>
            <Input
              className="w-28 text-right"
              id="vat"
              inputMode="decimal"
              onChange={(event) => setVat(event.target.value)}
              value={vat}
            />
          </div>
          <div className="border-t pt-3">
            <Total bold label="Amount" value={money(total)} />
          </div>
        </div>
      </section>

      <div className="flex flex-col-reverse gap-2 pb-8 sm:hidden">{actions}</div>

      <DamageProductPicker
        open={pickerRowId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPickerRowId(null);
            setProductSearch("");
          }
        }}
        search={productSearch}
        onSearchChange={setProductSearch}
        loading={catalogLoading}
        options={pickerOptions}
        onPick={pickProduct}
        title="Select product"
        description="Products in your stock. Search by Product ID, name or brand."
      />
    </div>
  );
}

const modeLabel = (mode: SaleMode) => (mode === "exchange" ? "Exchange" : "New");

function lineCode(row: Row, product: RowProduct | null) {
  if (!product) return null;
  return row.mode === "exchange"
    ? product.exchangeProductCode
    : product.productCode;
}

/** The product picker, then "— New / Exchange" for LPG products. */
function ProductCell({
  row,
  product,
  onPick,
  onModeChange,
}: {
  row: Row;
  product: RowProduct | null;
  onPick: () => void;
  onModeChange: (mode: SaleMode) => void;
}) {
  const outOfStock =
    product != null &&
    (product.availableQty == null ||
      product.availableQty < Math.max(1, toAmount(row.quantity)));
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="flex h-9 min-w-48 flex-1 items-center rounded-md border px-3 text-left hover:bg-muted/50"
          onClick={onPick}
          type="button"
        >
          {product ? (
            <span className="truncate font-medium">{product.label}</span>
          ) : (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Plus className="size-4" /> Select product
            </span>
          )}
        </button>
        {product?.isLpg ? (
          product.exchangeAllowed ? (
            <div
              className="grid grid-cols-2 overflow-hidden rounded-md border"
              role="radiogroup"
              aria-label="New or Exchange"
            >
              {(["new", "exchange"] as const).map((mode) => (
                // biome-ignore lint/a11y/useSemanticElements: segmented toggle
                <button
                  aria-checked={row.mode === mode}
                  className={cn(
                    "h-9 px-3 text-xs font-medium",
                    row.mode === mode
                      ? "bg-primary text-primary-foreground"
                      : "bg-background",
                  )}
                  key={mode}
                  onClick={() => onModeChange(mode)}
                  role="radio"
                  type="button"
                >
                  {mode === "new" ? "New" : "Exchange"}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-sm text-muted-foreground">— New</span>
          )
        ) : null}
      </div>
      {outOfStock ? (
        <p className="text-xs text-destructive">
          {product?.availableQty == null
            ? "No longer in your stock"
            : `Only ${product.availableQty} in stock`}
        </p>
      ) : null}
    </div>
  );
}

function PayeeSelect({
  customers,
  loading,
  value,
  onChange,
}: {
  customers: Customer[];
  loading: boolean;
  value: string;
  onChange: (customerId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = customers.find((customer) => customer.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id="payee"
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {selected
              ? customerName(selected)
              : loading
                ? "Loading customers…"
                : "Search customer"}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
        align="start"
      >
        <Command>
          <CommandInput placeholder="Search name or phone..." />
          <CommandList>
            <CommandEmpty>
              {loading ? "Loading…" : "No connected customer found."}
            </CommandEmpty>
            <CommandGroup>
              {customers.map((customer) => (
                <CommandItem
                  key={customer.id}
                  value={`${customerName(customer)} ${customer.phoneNumber ?? ""} ${customer.id}`}
                  onSelect={() => {
                    onChange(customer.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "size-4",
                      customer.id === value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">
                      {customerName(customer)}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[
                        customer.customerType === "warehouse"
                          ? "Wholesaler"
                          : "Retailer",
                        customer.phoneNumber,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** The picked customer: location, due amount and any alert (2026-12-14). */
function CustomerCard({ customer }: { customer: Customer }) {
  const due = Number(customer.dueAmount ?? 0);
  const alerts = customer.alerts ?? [];
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border bg-muted/20 p-3 text-sm">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{customerName(customer)}</span>
          <Badge variant="secondary">
            {customer.customerType === "warehouse" ? "Wholesaler" : "Retailer"}
          </Badge>
          {alerts.length > 0 ? (
            <span
              className="inline-flex items-center gap-1 text-amber-700"
              title={alerts.join("\n")}
            >
              <AlertTriangle className="size-4" />
              <span className="text-xs font-medium">{alerts.join(" · ")}</span>
            </span>
          ) : null}
        </div>
        <p className="flex items-start gap-1.5 text-muted-foreground">
          <MapPin className="mt-0.5 size-4 shrink-0" />
          {customer.address || "No location on file"}
        </p>
        {customer.phoneNumber ? (
          <p className="flex items-center gap-1.5 text-muted-foreground">
            <Phone className="size-4 shrink-0" />
            {customer.phoneNumber}
          </p>
        ) : null}
      </div>
      <div className="text-right">
        <p className="text-xs uppercase text-muted-foreground">Due</p>
        <p
          className={cn(
            "text-lg font-bold tabular-nums",
            due > 0 ? "text-amber-700" : "text-emerald-700",
          )}
        >
          {money(due)}
        </p>
      </div>
    </div>
  );
}

function Field({
  children,
  htmlFor,
  label,
}: {
  children: React.ReactNode;
  htmlFor?: string;
  label: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

function Total({
  bold,
  label,
  value,
}: {
  bold?: boolean;
  label: string;
  value: string;
}) {
  return (
    <div
      className={cn("flex justify-between", bold && "text-base font-bold")}
    >
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
