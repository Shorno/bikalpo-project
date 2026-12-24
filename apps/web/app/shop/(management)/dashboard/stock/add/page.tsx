"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  FileUp,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  type DamagePickerOption,
  DamageProductPicker,
} from "@/components/features/damage/damage-entry-parts";
import { SupplierSearchSelect } from "@/components/features/purchase/supplier-search-select";
import {
  MONEY_METHODS,
  type MoneyMethod,
  PaymentAccountPicker,
  startingAccountId,
} from "@/components/features/finance/payment-account-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  useConfirmManualPurchase,
  useManualPurchasePaymentAccounts,
  useManualPurchaseSuppliers,
  useSaveManualPurchaseDraft,
  useShopProductsForStock,
} from "@/hooks/use-shop-owner-api";
import { fileToDataUrl } from "@/lib/cloudinary";
import { client, orpc } from "@/utils/orpc";
import { BackLink } from "@/components/navigation/back-link";

type StockProduct = {
  id: number;
  productCode?: string | null;
  name: string;
  expiryEnabled?: boolean;
  variants: Array<{
    brandName: string | null;
    currentStock: number;
    inventoryId: number;
    operationalUnit: string;
    retailPrice: string | null;
    unitLabel: string;
    variantId: number;
  }>;
};

type StockVariant = StockProduct["variants"][number] & {
  productCode: string | null;
  productName: string;
  expiryEnabled: boolean;
};

type PurchaseRow = {
  exchangeQty: string;
  id: string;
  inventoryId: string;
  quantity: string;
  unitCost: string;
};

const dateValue = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
};
const createRow = (): PurchaseRow => ({
  exchangeQty: "0",
  id: crypto.randomUUID(),
  inventoryId: "",
  quantity: "",
  unitCost: "",
});
const toAmount = (value: string) => {
  const parsed = Number.parseFloat(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};
/** "12 KG cylinder" → "12KG", the variant as the mobile document shows it. */
const variantSize = (unitLabel: string) => {
  const match = unitLabel.match(/(\d+(?:\.\d+)?)\s*([a-z]+)/i);
  return match ? `${match[1]}${match[2].toUpperCase()}` : unitLabel;
};
const money = (value: number) =>
  `Tk${value.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;

/**
 * Manual Purchase / Add Stock (client review, 2026-11-28). Header fields at
 * most three to a row: Payee (search or add), Bill No (made automatically
 * when blank), Date (today); Account, Total Paid, Expiry Date (in place of
 * Payment Method); Batch ID, Location / Reference, Entry Mode. One batch and
 * expiry per entry: products with another expiry go in another entry. The
 * item table starts with one empty row; its product cell opens a search
 * modal. Columns: ID | Product Name | Variant | Qty | Rate.
 */
export default function AddStockPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const attachmentInput = useRef<HTMLInputElement>(null);
  const [productSearch, setProductSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedSearch(productSearch.trim()),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [productSearch]);
  const { data: productData, isLoading: productsLoading } =
    useShopProductsForStock(debouncedSearch);
  const { data: supplierData } = useManualPurchaseSuppliers();
  const { data: accountData } = useManualPurchasePaymentAccounts();
  const saveDraft = useSaveManualPurchaseDraft();
  const confirmPurchase = useConfirmManualPurchase();
  const products = ((productData as { products?: StockProduct[] } | undefined)
    ?.products ?? []) as StockProduct[];
  const suppliers = supplierData ?? [];
  const paymentAccounts = accountData?.paymentAccounts ?? [];
  const variants = useMemo<StockVariant[]>(
    () =>
      products.flatMap((product) =>
        product.variants.map((variant) => ({
          ...variant,
          productCode: product.productCode ?? null,
          productName: product.name,
          expiryEnabled: product.expiryEnabled === true,
        })),
      ),
    [products],
  );

  // Picked variants are kept here so a row stays filled when the search
  // that found it changes.
  const [picked, setPicked] = useState<Map<string, StockVariant>>(new Map());
  const variantFor = (inventoryId: string) => picked.get(inventoryId);

  const [supplierId, setSupplierId] = useState("");
  // The supplier page's Purchase button opens this page with ?supplier=<id>.
  useEffect(() => {
    const preset = new URLSearchParams(window.location.search).get("supplier");
    if (preset && /^\d+$/.test(preset)) setSupplierId(preset);
  }, []);
  const [billNo, setBillNo] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(dateValue);
  const [entryMode, setEntryMode] = useState<"exchange" | "new">("new");
  const [paymentAccountId, setPaymentAccountId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<MoneyMethod>("cash");
  const [paidAmount, setPaidAmount] = useState("0");
  const [expiryDate, setExpiryDate] = useState("");
  const [batchNo, setBatchNo] = useState("");
  const [locationReference, setLocationReference] = useState("");
  const [discount, setDiscount] = useState("0");
  const [vatAmount, setVatAmount] = useState("0");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<PurchaseRow[]>([createRow()]);
  const [pickerRowId, setPickerRowId] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<{
    name: string;
    url: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [idempotencyKey] = useState(
    () => `manual-purchase-${crypto.randomUUID()}`,
  );

  const subtotal = useMemo(
    () =>
      rows.reduce(
        (sum, row) => sum + toAmount(row.quantity) * toAmount(row.unitCost),
        0,
      ),
    [rows],
  );
  const total = Math.max(
    0,
    subtotal - toAmount(discount) + toAmount(vatAmount),
  );
  const paid = Math.min(total, Math.max(0, toAmount(paidAmount)));
  const due = Math.max(0, total - paid);
  const pending = saveDraft.isPending || confirmPurchase.isPending || uploading;
  const needsBatch = rows.some(
    (row) => variantFor(row.inventoryId)?.expiryEnabled,
  );
  const methodAccounts = paymentAccounts.filter(
    (item) => item.type === paymentMethod,
  );
  const accountId =
    paymentAccountId || startingAccountId(methodAccounts, paymentMethod);
  const selectedAccount = methodAccounts.find((item) => item.id === accountId);

  const updateRow = (id: string, field: keyof PurchaseRow, value: string) => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    );
  };

  const usedInventoryIds = new Set(
    rows.map((row) => row.inventoryId).filter(Boolean),
  );
  const pickerOptions: DamagePickerOption[] = variants
    .filter((variant) => !usedInventoryIds.has(String(variant.inventoryId)))
    .map((variant) => ({
      key: String(variant.inventoryId),
      productCode: variant.productCode,
      productName: variant.productName,
      variantLabel: [variant.brandName, variant.unitLabel]
        .filter(Boolean)
        .join(" · "),
      availableText: `Stock ${variant.currentStock}`,
    }));

  const pickVariant = (key: string) => {
    const variant = variants.find((item) => String(item.inventoryId) === key);
    if (!variant || !pickerRowId) return;
    setPicked((current) => new Map(current).set(key, variant));
    setRows((current) =>
      current.map((row) =>
        row.id === pickerRowId
          ? {
              ...row,
              inventoryId: key,
              unitCost: row.unitCost || variant.retailPrice || "",
            }
          : row,
      ),
    );
    setPickerRowId(null);
    setProductSearch("");
  };

  const createSupplier = async (name: string) => {
    const result = await client.shopOwner.createSupplier({ name });
    if (!result.supplier) throw new Error("Could not add the supplier");
    await queryClient.invalidateQueries({
      queryKey: orpc.purchase.getSuppliers.key(),
    });
    toast.success(`${name} added as a supplier`);
    return result.supplier.id;
  };

  const buildInput = () => {
    const filled = rows.filter(
      (row) => row.inventoryId && toAmount(row.quantity) > 0,
    );
    if (!supplierId) throw new Error("Select a supplier");
    if (filled.length === 0) throw new Error("Add at least one product row");
    // Products with expiry tracking are stocked by batch (client, 2026-11-24).
    if (filled.some((row) => variantFor(row.inventoryId)?.expiryEnabled)) {
      if (!batchNo.trim()) throw new Error("Enter a batch ID");
      if (!expiryDate) throw new Error("Enter an expiry date");
    }
    if (paid > 0 && !selectedAccount)
      throw new Error("Select a payment account");
    const items = filled.map((row) => ({
      batchNo: batchNo.trim() || null,
      exchangeQty: entryMode === "exchange" ? toAmount(row.exchangeQty) : 0,
      expiryDate: expiryDate || null,
      inventoryId: Number(row.inventoryId),
      quantity: toAmount(row.quantity),
      unitCost: toAmount(row.unitCost),
    }));
    return {
      attachmentName: attachment?.name ?? null,
      attachmentUrl: attachment?.url ?? null,
      discount: toAmount(discount),
      entryMode,
      idempotencyKey,
      items,
      locationReference: locationReference.trim() || null,
      note: note.trim() || null,
      paidAmount: paid,
      paymentAccountId:
        paid > 0 && selectedAccount ? Number(selectedAccount.id) : null,
      paymentMethod: paid > 0 && selectedAccount ? selectedAccount.type : null,
      purchaseDate,
      supplierId: Number(supplierId),
      supplierInvoiceNo: billNo.trim() || null,
      vatAmount: toAmount(vatAmount),
    };
  };

  const submit = async (mode: "confirm" | "draft") => {
    try {
      const result =
        mode === "draft"
          ? await saveDraft.mutateAsync(buildInput())
          : await confirmPurchase.mutateAsync(buildInput());
      if (result.verificationStatus === "on_hold") {
        toast.error(
          result.purchase.verificationMessage || "Manual purchase is on hold",
        );
        return;
      }
      const bill =
        result.purchase.supplierInvoiceNo || result.purchase.purchaseNumber;
      toast.success(
        mode === "draft"
          ? `${bill} saved as a verified draft`
          : `${bill} confirmed and stock added`,
      );
      router.push(
        mode === "draft"
          ? `/dashboard/purchases/manual/${result.purchase.id}`
          : "/dashboard/stock",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Manual purchase failed",
      );
    }
  };

  const uploadAttachment = async (file?: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024)
      return toast.error("Attachment must be 10 MB or smaller");
    setUploading(true);
    try {
      const result = await client.cloudinary.uploadDocument({
        file: await fileToDataUrl(file),
        folder: "manual-purchases",
      });
      if (!result.success)
        throw new Error(result.error || "Attachment upload failed");
      setAttachment({ name: file.name, url: result.url });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Attachment upload failed",
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button asChild size="icon" variant="ghost">
              <BackLink aria-label="Back to stock" href="/dashboard/stock">
                <ArrowLeft />
              </BackLink>
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold">
                Manual Purchase / Add Stock
              </h1>
              <p className="text-sm text-muted-foreground">
                One connected inventory, payment, and accounting entry
              </p>
            </div>
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <Button asChild variant="outline">
              <Link href="/dashboard/stock">Cancel</Link>
            </Button>
            <Button
              disabled={pending}
              onClick={() => void submit("draft")}
              variant="outline"
            >
              <Save /> Save Draft
            </Button>
            <Button disabled={pending} onClick={() => void submit("confirm")}>
              {pending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <CheckCircle2 />
              )}{" "}
              Confirm & Add Stock
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 sm:px-6">
        <section className="space-y-4 border-b pb-6">
          <div className="flex items-baseline justify-end gap-2">
            <span className="text-xs font-semibold uppercase text-muted-foreground">
              Amount
            </span>
            <span className="text-2xl font-bold tabular-nums">
              {money(total)}
            </span>
          </div>
          <div className="grid gap-x-4 gap-y-4 md:grid-cols-3">
            <Field htmlFor="payee" label="Payee Name *">
              <SupplierSearchSelect
                id="payee"
                suppliers={suppliers}
                value={supplierId}
                onChange={setSupplierId}
                onCreate={createSupplier}
              />
            </Field>
            <Field htmlFor="bill-no" label="ID / Bill No">
              <Input
                id="bill-no"
                onChange={(event) => setBillNo(event.target.value)}
                placeholder="Made automatically if blank"
                value={billNo}
              />
            </Field>
            <Field htmlFor="purchase-date" label="Date *">
              <Input
                id="purchase-date"
                onChange={(event) => setPurchaseDate(event.target.value)}
                type="date"
                value={purchaseDate}
              />
            </Field>

            <Field
              htmlFor="account"
              label={`Payment Account ${paid > 0 ? "*" : ""}`}
            >
              <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-2">
                <Select
                  onValueChange={(next) => {
                    setPaymentMethod(next as MoneyMethod);
                    setPaymentAccountId("");
                  }}
                  value={paymentMethod}
                >
                  <SelectTrigger aria-label="Payment method" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONEY_METHODS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <PaymentAccountPicker
                  accounts={methodAccounts}
                  id="account"
                  method={paymentMethod}
                  onChange={setPaymentAccountId}
                  value={selectedAccount?.id ?? ""}
                />
              </div>
            </Field>
            <Field htmlFor="paid" label="Total Paid">
              <Input
                id="paid"
                inputMode="decimal"
                onChange={(event) => setPaidAmount(event.target.value)}
                value={paidAmount}
              />
            </Field>
            <Field
              htmlFor="expiry"
              label={`Expiry Date ${needsBatch ? "*" : ""}`}
            >
              <Input
                id="expiry"
                min={purchaseDate}
                onChange={(event) => setExpiryDate(event.target.value)}
                type="date"
                value={expiryDate}
              />
            </Field>

            <Field htmlFor="batch" label={`Batch ID ${needsBatch ? "*" : ""}`}>
              <Input
                id="batch"
                maxLength={100}
                onChange={(event) => setBatchNo(event.target.value)}
                placeholder="e.g. B-2026-11"
                value={batchNo}
              />
            </Field>
            <Field htmlFor="location" label="Location / Reference">
              <Input
                id="location"
                maxLength={200}
                onChange={(event) => setLocationReference(event.target.value)}
                placeholder="e.g. Rack B, shelf 3"
                value={locationReference}
              />
            </Field>
            <Field label="Entry Mode">
              <div className="grid grid-cols-2 overflow-hidden rounded-md border">
                {(["new", "exchange"] as const).map((mode) => (
                  <button
                    className={`h-9 text-sm font-medium capitalize ${entryMode === mode ? "bg-primary text-primary-foreground" : "bg-background"}`}
                    key={mode}
                    onClick={() => setEntryMode(mode)}
                    type="button"
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </Field>
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">Item Entry</h2>
            <p className="text-sm text-muted-foreground">
              Products in one entry share the batch and expiry above.
            </p>
          </div>
          {/* Phone: one card per item, per the client's mobile document
              (2026-12-18): the product (with New/Exchange) | variant | rate
              in one row, the Product ID under it, and the quantity at the
              right; trash at the top. */}
          <div className="space-y-3 md:hidden">
            {rows.map((row) => {
              const selected = variantFor(row.inventoryId);
              const type = entryMode === "exchange" ? "Exchange" : "New";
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
                      {selected ? (
                        <span className="line-clamp-3 font-medium leading-snug">
                          {selected.productName} - {type}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-muted-foreground">
                          <Plus className="size-4" /> Select product
                        </span>
                      )}
                    </button>
                    <div className="flex h-9 items-center truncate rounded-md border px-2 text-sm text-muted-foreground">
                      {selected ? variantSize(selected.unitLabel) : "—"}
                    </div>
                    <Input
                      aria-label="Rate"
                      className="h-9 px-2 text-right tabular-nums"
                      inputMode="decimal"
                      onChange={(event) =>
                        updateRow(row.id, "unitCost", event.target.value)
                      }
                      placeholder="Rate"
                      value={row.unitCost}
                    />
                  </div>
                  <div className="mt-2 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5 pt-1 text-sm">
                      <p className="text-muted-foreground">
                        {type}{" "}
                        <span className="tabular-nums">
                          [ {selected?.productCode ?? "—"} ]
                        </span>
                      </p>
                      {entryMode === "exchange" ? (
                        <label className="flex items-center gap-2 whitespace-nowrap pl-3 text-muted-foreground">
                          · Empty return
                          <Input
                            aria-label="Empty return quantity"
                            className="h-8 w-16 text-center tabular-nums"
                            inputMode="decimal"
                            onChange={(event) =>
                              updateRow(
                                row.id,
                                "exchangeQty",
                                event.target.value,
                              )
                            }
                            value={row.exchangeQty}
                          />
                        </label>
                      ) : null}
                    </div>
                    <Input
                      aria-label="Quantity"
                      className="h-9 w-24 shrink-0 text-center tabular-nums"
                      inputMode="decimal"
                      onChange={(event) =>
                        updateRow(row.id, "quantity", event.target.value)
                      }
                      placeholder="Qty"
                      value={row.quantity}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="hidden overflow-x-auto rounded-md border md:block">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="w-24 px-3 py-3">ID</th>
                  <th className="px-3 py-3">Product Name *</th>
                  <th className="px-3 py-3">Variant</th>
                  <th className="w-28 px-3 py-3">Qty *</th>
                  {entryMode === "exchange" && (
                    <th className="w-28 px-3 py-3">Exchange</th>
                  )}
                  <th className="w-32 px-3 py-3">Rate *</th>
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const selected = variantFor(row.inventoryId);
                  return (
                    <tr className="border-t" key={row.id}>
                      <td className="px-3 py-2 text-xs tabular-nums text-muted-foreground">
                        {selected?.productCode ?? "—"}
                      </td>
                      <td className="px-3 py-2">
                        <button
                          className="flex h-9 w-full min-w-48 items-center rounded-md border px-3 text-left hover:bg-muted/50"
                          onClick={() => setPickerRowId(row.id)}
                          type="button"
                        >
                          {selected ? (
                            <span className="truncate font-medium">
                              {selected.productName}
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 text-muted-foreground">
                              <Plus className="size-4" /> Select product
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {selected
                          ? [selected.brandName, selected.unitLabel]
                              .filter(Boolean)
                              .join(" · ")
                          : "—"}
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          aria-label="Quantity"
                          className="w-24"
                          inputMode="decimal"
                          onChange={(event) =>
                            updateRow(row.id, "quantity", event.target.value)
                          }
                          value={row.quantity}
                        />
                      </td>
                      {entryMode === "exchange" && (
                        <td className="px-3 py-2">
                          <Input
                            aria-label="Exchange quantity"
                            className="w-24"
                            inputMode="decimal"
                            onChange={(event) =>
                              updateRow(
                                row.id,
                                "exchangeQty",
                                event.target.value,
                              )
                            }
                            value={row.exchangeQty}
                          />
                        </td>
                      )}
                      <td className="px-3 py-2">
                        <Input
                          aria-label="Rate"
                          className="w-28"
                          inputMode="decimal"
                          onChange={(event) =>
                            updateRow(row.id, "unitCost", event.target.value)
                          }
                          value={row.unitCost}
                        />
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
          <Button
            onClick={() => setRows((current) => [...current, createRow()])}
            variant="outline"
          >
            <Plus /> Add Row
          </Button>
        </section>

        <section className="grid gap-6 border-y py-6 lg:grid-cols-[minmax(0,1fr)_360px]">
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
              <button
                className="flex min-h-28 w-full flex-col items-center justify-center rounded-md border border-dashed text-sm"
                onClick={() => attachmentInput.current?.click()}
                type="button"
              >
                {uploading ? (
                  <Loader2 className="mb-2 animate-spin" />
                ) : (
                  <FileUp className="mb-2" />
                )}
                <span className="font-medium">
                  {attachment?.name || "Add attachment"}
                </span>
                <span className="text-xs text-muted-foreground">
                  PDF or photo, max 10 MB
                </span>
              </button>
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
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="discount">Discount</Label>
              <Input
                className="w-32 text-right"
                id="discount"
                inputMode="decimal"
                onChange={(event) => setDiscount(event.target.value)}
                value={discount}
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="vat">VAT / Tax</Label>
              <Input
                className="w-32 text-right"
                id="vat"
                inputMode="decimal"
                onChange={(event) => setVatAmount(event.target.value)}
                value={vatAmount}
              />
            </div>
            <div className="border-t pt-3">
              <Total bold label="Amount" value={money(total)} />
            </div>
            <Total label="Total Paid" value={money(paid)} />
            <Total
              bold
              className={due > 0 ? "text-amber-700" : "text-emerald-700"}
              label="Amount Due"
              value={money(due)}
            />
          </div>
        </section>
        <div className="flex flex-col gap-2 pb-8 sm:hidden">
          <Button disabled={pending} onClick={() => void submit("confirm")}>
            <CheckCircle2 /> Confirm & Add Stock
          </Button>
          <Button
            disabled={pending}
            onClick={() => void submit("draft")}
            variant="outline"
          >
            <Save /> Save Draft
          </Button>
          <Button asChild variant="ghost">
            <Link href="/dashboard/stock">
              <X /> Cancel
            </Link>
          </Button>
        </div>
      </main>

      <DamageProductPicker
        open={pickerRowId !== null}
        onOpenChange={(open) => {
          if (!open) setPickerRowId(null);
        }}
        search={productSearch}
        onSearchChange={setProductSearch}
        loading={productsLoading}
        options={pickerOptions}
        onPick={pickVariant}
        title="Select product"
        description="Search by Product ID, name or brand."
      />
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
  label: string;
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
  className = "",
  label,
  value,
}: {
  bold?: boolean;
  className?: string;
  label: string;
  value: string;
}) {
  return (
    <div
      className={`flex justify-between ${bold ? "text-base font-bold" : ""} ${className}`}
    >
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
