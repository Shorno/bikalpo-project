"use client";

import { authorizeShopPermission } from "@bikalpo-project/auth/shop-permissions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  Minus,
  Plus,
  Printer,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { useShopMyAccess } from "@/hooks/use-shop-staff-api";
import { downloadRetailerPosReceipt } from "@/lib/retailer-pos-receipt";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

type CartLine = {
  variantId: number;
  productId: number;
  productName: string;
  variantLabel: string;
  productCode?: string | null;
  unitLabel: string;
  availableQty: number;
  unitPrice: number;
  quantity: number;
};

type Adjustment = { mode: "fixed" | "percentage"; value: number };

/** "12 KG cylinder" → "12KG": the size, as the client's document shows it. */
function variantSize(label: string) {
  const match = label.match(/(\d+(?:\.\d+)?)\s*([a-z]+)/i);
  return match ? `${match[1]}${match[2].toUpperCase()}` : label;
}

type SelectedCustomer = {
  id: number;
  name: string;
  phone: string | null;
  isDefault?: boolean;
};

const emptyFilters = {
  typeId: "all",
  categoryId: "all",
  subCategoryId: "all",
  coreProductId: "all",
  brandId: "all",
  pack: "all",
};

function amount(base: number, adjustment: Adjustment) {
  return adjustment.mode === "percentage"
    ? base * (adjustment.value / 100)
    : adjustment.value;
}

function formatMoney(value: number | string | null | undefined) {
  return new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));
}

function receiptHtml(detail: any) {
  const sale = detail.sale;
  return `<!doctype html><html><head><title>${sale.invoiceNo}</title><style>
  body{font-family:Segoe UI,sans-serif;color:#17201c;max-width:360px;margin:0 auto;padding:18px;font-size:12px}
  h1{font-size:18px;margin:0}.muted{color:#647067}.center{text-align:center}.rule{border-top:1px dashed #8b978f;margin:12px 0}
  table{width:100%;border-collapse:collapse}td{padding:4px 0;vertical-align:top}.right{text-align:right}.total{font-size:15px;font-weight:700}
  @media print{body{padding:0}}
  </style></head><body><div class="center"><h1>${detail.shop.name}</h1><div>${detail.shop.address || ""}</div><div>${detail.shop.phone || ""}</div></div>
  <div class="rule"></div><div><b>${sale.invoiceNo}</b></div><div>${new Date(sale.createdAt).toLocaleString("en-BD")}</div><div>${sale.customerName}${sale.customerPhone ? ` · ${sale.customerPhone}` : ""}</div>
  <div class="rule"></div><table>${sale.items.map((item: any) => `<tr><td>${item.productName}<br><span class="muted">${item.quantity} ${item.unitLabel} × BDT ${formatMoney(item.unitPrice)}</span></td><td class="right">${formatMoney(item.lineTotal)}</td></tr>`).join("")}</table>
  <div class="rule"></div><table><tr><td>Subtotal</td><td class="right">BDT ${formatMoney(sale.subtotal)}</td></tr><tr><td>Discount</td><td class="right">− BDT ${formatMoney(sale.discount)}</td></tr><tr><td>VAT</td><td class="right">BDT ${formatMoney(sale.tax)}</td></tr><tr class="total"><td>Total</td><td class="right">BDT ${formatMoney(sale.total)}</td></tr><tr><td>Paid</td><td class="right">BDT ${formatMoney(sale.paid)}</td></tr><tr><td>Due</td><td class="right">BDT ${formatMoney(sale.due)}</td></tr>${Number(sale.changeAmount) > 0 ? `<tr><td>Change</td><td class="right">BDT ${formatMoney(sale.changeAmount)}</td></tr>` : ""}</table>
  <div class="rule"></div><div class="center muted">Counter sale · Served by ${sale.soldBy?.name || detail.shop.ownerName}</div></body></html>`;
}

const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
  { value: "online", label: "Online Payment" },
] as const;

export default function RetailerPosPage() {
  const queryClient = useQueryClient();
  const access = useShopMyAccess();
  const canCreateSale = access.data
    ? authorizeShopPermission(access.data.permissions, "shop_pos", "create")
    : false;
  const canDeleteHeldCart = access.data
    ? authorizeShopPermission(access.data.permissions, "shop_pos", "delete")
    : false;
  const canCreateCustomer = access.data
    ? authorizeShopPermission(
        access.data.permissions,
        "shop_customers",
        "create",
      )
    : false;
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedCustomer, setSelectedCustomer] =
    useState<SelectedCustomer | null>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [discount, setDiscount] = useState<Adjustment>({
    mode: "fixed",
    value: 0,
  });
  const [tax, setTax] = useState<Adjustment>({ mode: "fixed", value: 0 });
  const [paymentMethod, setPaymentMethod] = useState<
    "cash" | "bank" | "online"
  >("cash");
  const [tendered, setTendered] = useState("");
  const [transactionRef, setTransactionRef] = useState("");
  const [note, setNote] = useState("");
  const [activeHeldCartId, setActiveHeldCartId] = useState<number | null>(null);
  const [customerDialog, setCustomerDialog] = useState(false);
  const [customerForm, setCustomerForm] = useState({
    name: "",
    phone: "",
    address: "",
  });
  const [receiptSaleId, setReceiptSaleId] = useState<number | null>(null);
  const checkoutRequestId = useRef<string | null>(null);

  const bootstrapQuery = useQuery(
    orpc.retailerPos.getBootstrap.queryOptions({ input: {} }),
  );
  const catalogInput = useMemo(
    () => ({
      search: search || undefined,
      typeId: filters.typeId === "all" ? undefined : Number(filters.typeId),
      categoryId:
        filters.categoryId === "all" ? undefined : Number(filters.categoryId),
      subCategoryId:
        filters.subCategoryId === "all"
          ? undefined
          : Number(filters.subCategoryId),
      coreProductId:
        filters.coreProductId === "all"
          ? undefined
          : Number(filters.coreProductId),
      brandId: filters.brandId === "all" ? undefined : Number(filters.brandId),
      pack: filters.pack === "all" ? undefined : filters.pack,
    }),
    [filters, search],
  );
  const catalogQuery = useQuery(
    orpc.retailerPos.getCatalog.queryOptions({ input: catalogInput }),
  );
  const customersQuery = useQuery(
    orpc.retailerPos.searchCustomers.queryOptions({
      input: { search: customerSearch || undefined },
    }),
  );
  const heldQuery = useQuery(
    orpc.retailerPos.listHeldCarts.queryOptions({ input: {} }),
  );
  const receiptQuery = useQuery({
    ...orpc.retailerPos.getSale.queryOptions({
      input: { saleId: receiptSaleId ?? 0 },
    }),
    enabled: receiptSaleId !== null,
  });

  useEffect(() => {
    if (!selectedCustomer && bootstrapQuery.data?.defaultCustomer) {
      setSelectedCustomer(bootstrapQuery.data.defaultCustomer);
    }
  }, [bootstrapQuery.data?.defaultCustomer, selectedCustomer]);

  const subtotal = cart.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  const discountAmount = Math.min(
    subtotal,
    Math.max(0, amount(subtotal, discount)),
  );
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.max(0, amount(taxable, tax));
  const total = taxable + taxAmount;
  const tenderedNumber = Math.max(0, Number(tendered || 0));
  const paid = Math.min(total, tenderedNumber);
  const due = Math.max(0, total - paid);
  const change = Math.max(0, tenderedNumber - total);

  const resetCart = () => {
    setCart([]);
    setSelectedCustomer(bootstrapQuery.data?.defaultCustomer ?? null);
    setDiscount({ mode: "fixed", value: 0 });
    setTax({ mode: "fixed", value: 0 });
    setPaymentMethod("cash");
    setTendered("");
    setTransactionRef("");
    setNote("");
    setActiveHeldCartId(null);
  };

  const createCustomerMutation = useMutation({
    mutationFn: (input: typeof customerForm) =>
      orpc.retailerPos.createCustomer.call(input),
    onSuccess: ({ customer }) => {
      setSelectedCustomer(customer);
      setCustomerDialog(false);
      setCustomerForm({ name: "", phone: "", address: "" });
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.searchCustomers.key(),
      });
      toast.success("Customer added to this shop");
    },
    onError: (error) => toast.error(error.message),
  });

  const selectCustomerMutation = useMutation({
    mutationFn: async (
      customer: NonNullable<typeof customersQuery.data>["customers"][number],
    ) => {
      if (customer.id) return { customer };
      return orpc.retailerPos.createCustomer.call({
        name: customer.name,
        phone: customer.phone || "",
        address: customer.address || undefined,
        linkedUserId: customer.linkedUserId || undefined,
      });
    },
    onSuccess: ({ customer }) => {
      if (!customer.id) return;
      setSelectedCustomer({
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        isDefault: customer.isDefault,
      });
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.searchCustomers.key(),
      });
    },
    onError: (error) => toast.error(error.message),
  });

  const holdMutation = useMutation({
    mutationFn: () =>
      orpc.retailerPos.holdCart.call({
        customerId: selectedCustomer?.id,
        discount,
        tax,
        note: note || undefined,
        items: cart.map(({ variantId, quantity, unitPrice }) => ({
          variantId,
          quantity,
          expectedUnitPrice: unitPrice,
        })),
      }),
    onSuccess: () => {
      toast.success("Cart held without reserving stock");
      resetCart();
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.listHeldCarts.key(),
      });
    },
    onError: (error) => toast.error(error.message),
  });

  const checkoutMutation = useMutation({
    mutationFn: () => {
      checkoutRequestId.current ||= crypto.randomUUID();
      return orpc.retailerPos.completeSale.call({
        checkoutRequestId: checkoutRequestId.current,
        customerId: selectedCustomer?.id,
        paymentMethod,
        tenderedAmount: tenderedNumber,
        transactionRef: transactionRef || undefined,
        discount,
        tax,
        note: note || undefined,
        heldCartId: activeHeldCartId ?? undefined,
        items: cart.map(({ variantId, quantity, unitPrice }) => ({
          variantId,
          quantity,
          expectedUnitPrice: unitPrice,
        })),
      });
    },
    onSuccess: (result) => {
      checkoutRequestId.current = null;
      setReceiptSaleId(result.saleId);
      resetCart();
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.getCatalog.key(),
      });
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.listHeldCarts.key(),
      });
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.listSales.key(),
      });
      toast.success(`Sale completed · ${result.invoiceNo}`);
    },
    onError: (error) => toast.error(error.message),
  });

  const cancelHeldMutation = useMutation({
    mutationFn: (cartId: number) =>
      orpc.retailerPos.cancelHeldCart.call({ cartId }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.listHeldCarts.key(),
      }),
    onError: (error) => toast.error(error.message),
  });

  const addProduct = (variant: any) => {
    setCart((current) => {
      const existing = current.find(
        (line) => line.variantId === variant.variantId,
      );
      if (existing) {
        if (existing.quantity + 1 > existing.availableQty) {
          toast.error("No more stock is available");
          return current;
        }
        return current.map((line) =>
          line.variantId === variant.variantId
            ? { ...line, quantity: line.quantity + 1 }
            : line,
        );
      }
      return [...current, { ...variant, quantity: 1 }];
    });
  };

  const updateQuantity = (variantId: number, next: number) => {
    setCart((current) =>
      current
        .map((line) =>
          line.variantId === variantId
            ? {
                ...line,
                quantity: Math.min(line.availableQty, Math.max(0, next)),
              }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  };

  const restoreHeldCart = (held: any) => {
    const catalog = catalogQuery.data?.variants ?? [];
    const restored: CartLine[] = [];
    for (const item of held.cartData.items) {
      const current = catalog.find(
        (variant) => variant.variantId === item.variantId,
      );
      if (!current) continue;
      restored.push({ ...current, quantity: Number(item.quantity) });
    }
    setCart(restored);
    setDiscount(
      held.cartData.discount ?? { mode: "fixed", value: Number(held.discount) },
    );
    setTax(held.cartData.tax ?? { mode: "fixed", value: Number(held.tax) });
    setNote(held.cartData.note ?? "");
    setSelectedCustomer(
      held.customer ?? bootstrapQuery.data?.defaultCustomer ?? null,
    );
    setActiveHeldCartId(held.id);
    toast.info("Held Cart restored with current prices and stock");
  };

  const setFilter = (key: keyof typeof filters, value: string) => {
    const order = [
      "typeId",
      "categoryId",
      "subCategoryId",
      "coreProductId",
      "brandId",
      "pack",
    ] as const;
    const index = order.indexOf(key);
    setFilters((current) => ({
      ...current,
      ...Object.fromEntries(
        order.slice(index + 1).map((child) => [child, "all"]),
      ),
      [key]: value,
    }));
  };

  const canComplete =
    cart.length > 0 &&
    tendered !== "" &&
    (due <= 0 ||
      Boolean(
        selectedCustomer &&
          !selectedCustomer.isDefault &&
          selectedCustomer.phone,
      ));

  // Plain dashboard styling (2026-12-20): app tokens, no custom palette, no
  // hero, flat cards; no SKU anywhere (Product ID replaced it).
  const units = cart.reduce((sum, line) => sum + line.quantity, 0);
  const heldCarts = heldQuery.data?.carts ?? [];
  const variants = catalogQuery.data?.variants ?? [];

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Point of Sale</h1>
      </header>

      <main className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <section className="min-w-0 space-y-4">
          <div className="rounded-xl border bg-card p-4 max-md:p-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search product, brand or size"
                className="h-11 pl-10"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3 2xl:grid-cols-6">
              {(
                [
                  ["typeId", "Type", catalogQuery.data?.options.types],
                  [
                    "categoryId",
                    "Category",
                    catalogQuery.data?.options.categories,
                  ],
                  [
                    "subCategoryId",
                    "Subcategory",
                    catalogQuery.data?.options.subCategories,
                  ],
                  [
                    "coreProductId",
                    "Identity",
                    catalogQuery.data?.options.coreProducts,
                  ],
                  ["brandId", "Brand", catalogQuery.data?.options.brands],
                ] as const
              ).map(([key, label, options]) => (
                <Select
                  key={key}
                  value={filters[key]}
                  onValueChange={(value) => setFilter(key, value)}
                >
                  <SelectTrigger className="h-9 w-full text-xs">
                    <SelectValue placeholder={label} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All {label}</SelectItem>
                    {options?.map((option) => (
                      <SelectItem key={option.id} value={String(option.id)}>
                        {option.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ))}
              <Select
                value={filters.pack}
                onValueChange={(value) => setFilter("pack", value)}
              >
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue placeholder="Pack / weight" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All packs</SelectItem>
                  {catalogQuery.data?.options.packs.map((pack) => (
                    <SelectItem key={pack} value={pack}>
                      {pack}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {Object.values(filters).some((value) => value !== "all") && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setFilters(emptyFilters)}
                className="mt-2 h-8 px-2 text-xs"
              >
                <X className="size-3.5" /> Clear filters
              </Button>
            )}
          </div>

          {heldCarts.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {heldCarts.map((held) => (
                <div
                  key={held.id}
                  className="flex min-w-56 items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2"
                >
                  <button
                    type="button"
                    className="min-w-0 text-left"
                    onClick={() => restoreHeldCart(held)}
                  >
                    <div className="truncate text-sm font-medium">
                      Held · {held.customer?.name || "Walk-in"}
                    </div>
                    <div className="truncate text-xs tabular-nums text-muted-foreground">
                      ৳{formatMoney(held.total)} · {held.heldRef}
                    </div>
                  </button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 shrink-0 text-muted-foreground"
                    aria-label={`Cancel held sale ${held.heldRef}`}
                    disabled={!canDeleteHeldCart}
                    onClick={() => cancelHeldMutation.mutate(held.id)}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-sm font-semibold">Products</h2>
              <span className="text-xs tabular-nums text-muted-foreground">
                {variants.length}
              </span>
            </div>

            {catalogQuery.isLoading ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-24 animate-pulse rounded-lg border bg-muted/40"
                  />
                ))}
              </div>
            ) : variants.length === 0 ? (
              <div className="rounded-lg border border-dashed px-4 py-12 text-center">
                <p className="text-sm font-medium">No sellable stock found</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                  Clear the filters, or set retail prices and stock first.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
                {variants.map((variant) => (
                  <button
                    key={variant.variantId}
                    type="button"
                    onClick={() => addProduct(variant)}
                    className="flex min-h-24 flex-col rounded-lg border bg-card p-3 text-left transition-colors hover:border-foreground/30 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="line-clamp-2 text-sm font-medium leading-snug">
                      {variant.productName}
                    </span>
                    <span className="mt-0.5 truncate text-xs text-muted-foreground">
                      {[variant.brandName, variant.pack]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <span className="mt-auto flex items-baseline justify-between gap-2 pt-2">
                      <span className="whitespace-nowrap text-sm font-semibold tabular-nums">
                        ৳{formatMoney(variant.unitPrice)}
                      </span>
                      <span className="truncate text-xs tabular-nums text-muted-foreground">
                        {variant.availableQty} {variant.unitLabel}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        <aside className="rounded-xl border bg-card xl:sticky xl:top-4 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold">Current sale</h2>
              <p className="text-xs tabular-nums text-muted-foreground">
                {cart.length} {cart.length === 1 ? "line" : "lines"} · {units}{" "}
                {units === 1 ? "unit" : "units"}
              </p>
            </div>
            {cart.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground hover:text-destructive"
                onClick={resetCart}
              >
                Clear
              </Button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto border-b p-4">
            {cart.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Tap a product to add it.
              </p>
            ) : (
              // Sales Entry as the client's mobile document shows it:
              // Product | Variant | Rate, the Product ID under the name and
              // the − qty + stepper under the rate.
              <div className="overflow-hidden rounded-lg border">
                <div className="grid grid-cols-[minmax(0,1fr)_3.75rem_6.5rem] gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
                  <span>Product</span>
                  <span>Variant</span>
                  <span className="text-right">Rate</span>
                </div>
                <div className="divide-y">
                  {cart.map((line) => (
                    <div
                      key={line.variantId}
                      className="grid grid-cols-[minmax(0,1fr)_3.75rem_6.5rem] gap-x-2 gap-y-1.5 px-3 py-2.5 text-sm"
                    >
                      <span className="min-w-0 font-medium leading-snug">
                        {line.productName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {variantSize(line.variantLabel)}
                      </span>
                      <span className="text-right font-medium tabular-nums">
                        ৳
                        {line.unitPrice.toLocaleString("en-US", {
                          maximumFractionDigits: 2,
                        })}
                      </span>
                      <span className="col-span-2 self-center text-xs tabular-nums text-muted-foreground">
                        {line.productCode ?? ""}
                      </span>
                      <div className="flex items-center justify-end">
                        <div className="flex items-center rounded-md border">
                          <button
                            type="button"
                            aria-label={`One less ${line.productName}`}
                            className="p-1.5 hover:bg-muted"
                            onClick={() =>
                              updateQuantity(line.variantId, line.quantity - 1)
                            }
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="min-w-8 text-center text-sm font-medium tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`One more ${line.productName}`}
                            className="p-1.5 hover:bg-muted"
                            onClick={() =>
                              updateQuantity(line.variantId, line.quantity + 1)
                            }
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4 p-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <Label className="text-xs">Customer</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={!canCreateCustomer}
                  onClick={() => setCustomerDialog(true)}
                >
                  <UserPlus className="size-3.5" /> Add
                </Button>
              </div>
              <Select
                value={selectedCustomer ? `pos:${selectedCustomer.id}` : ""}
                onValueChange={(value) => {
                  const customer = customersQuery.data?.customers.find(
                    (item) => item.key === value,
                  );
                  if (customer) selectCustomerMutation.mutate(customer);
                }}
              >
                <SelectTrigger className="h-10 w-full">
                  <SelectValue placeholder="Select customer" />
                </SelectTrigger>
                <SelectContent>
                  <div className="p-2">
                    <Input
                      value={customerSearch}
                      onChange={(event) =>
                        setCustomerSearch(event.target.value)
                      }
                      placeholder="Search name or phone"
                      className="h-8"
                    />
                  </div>
                  {customersQuery.data?.customers.map((customer) => (
                    <SelectItem key={customer.key} value={customer.key}>
                      {customer.name}
                      {customer.phone ? ` · ${customer.phone}` : ""}
                      {customer.source === "online" ? " · Online" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {due > 0 && selectedCustomer?.isDefault && (
                <p className="mt-1.5 text-xs text-amber-700">
                  Select a named customer with phone to leave an Outstanding
                  Balance.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <AdjustmentField
                label="Discount"
                value={discount}
                onChange={setDiscount}
              />
              <AdjustmentField label="VAT" value={tax} onChange={setTax} />
            </div>

            <div className="border-y py-3 text-sm">
              <SummaryRow label="Subtotal" value={subtotal} />
              <SummaryRow label="Discount" value={-discountAmount} muted />
              <SummaryRow label="VAT" value={taxAmount} muted />
              <div className="mt-2 border-t pt-2">
                <SummaryRow label="Total" value={total} strong />
              </div>
            </div>

            <div>
              <Label className="mb-1.5 block text-xs">Payment method</Label>
              {/* Cash, Bank, Online Payment; Cash by default (client 2026-12-20). */}
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map(({ value: method, label }) => (
                  <Button
                    key={method}
                    type="button"
                    size="sm"
                    variant={paymentMethod === method ? "default" : "outline"}
                    aria-pressed={paymentMethod === method}
                    onClick={() => setPaymentMethod(method)}
                    className="text-xs"
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block text-xs">Tendered / Paid</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={tendered}
                  onChange={(event) => setTendered(event.target.value)}
                  placeholder={formatMoney(total)}
                  className="tabular-nums"
                />
              </div>
              <div>
                <Label className="mb-1.5 block text-xs">Reference</Label>
                <Input
                  value={transactionRef}
                  onChange={(event) => setTransactionRef(event.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>

            {(due > 0 || change > 0) && (
              <div
                className={cn(
                  "flex items-center justify-between text-sm font-medium",
                  due > 0 ? "text-amber-700" : "text-foreground",
                )}
              >
                <span>{due > 0 ? "Outstanding Balance" : "Change"}</span>
                <span className="tabular-nums">
                  ৳{formatMoney(due || change)}
                </span>
              </div>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                disabled={
                  !canCreateSale || cart.length === 0 || holdMutation.isPending
                }
                onClick={() => holdMutation.mutate()}
              >
                Hold
              </Button>
              <Button
                className="flex-[1.6]"
                disabled={
                  !canCreateSale || !canComplete || checkoutMutation.isPending
                }
                onClick={() => checkoutMutation.mutate()}
              >
                {checkoutMutation.isPending ? "Completing…" : "Complete sale"}
              </Button>
            </div>
          </div>
        </aside>
      </main>

      <Dialog open={customerDialog} onOpenChange={setCustomerDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add POS Customer</DialogTitle>
            <DialogDescription>
              Phone is required so Due payments stay attached to the right
              person.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Name</Label>
              <Input
                className="mt-1"
                value={customerForm.name}
                onChange={(event) =>
                  setCustomerForm({ ...customerForm, name: event.target.value })
                }
              />
            </div>
            <div>
              <Label>Phone</Label>
              <Input
                className="mt-1"
                value={customerForm.phone}
                onChange={(event) =>
                  setCustomerForm({
                    ...customerForm,
                    phone: event.target.value,
                  })
                }
              />
            </div>
            <div>
              <Label>Address</Label>
              <Input
                className="mt-1"
                value={customerForm.address}
                onChange={(event) =>
                  setCustomerForm({
                    ...customerForm,
                    address: event.target.value,
                  })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustomerDialog(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                customerForm.name.trim().length < 2 ||
                customerForm.phone.trim().length < 7 ||
                !canCreateCustomer ||
                createCustomerMutation.isPending
              }
              onClick={() => createCustomerMutation.mutate(customerForm)}
            >
              Add customer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={receiptSaleId !== null}
        onOpenChange={(open) => !open && setReceiptSaleId(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Sale completed
            </DialogTitle>
            <DialogDescription>
              {receiptQuery.data?.sale.invoiceNo}
            </DialogDescription>
          </DialogHeader>
          {receiptQuery.data && (
            <div className="rounded-lg border p-5">
              <div className="text-center">
                <div className="font-semibold">
                  {receiptQuery.data.shop.name}
                </div>
                <div className="text-xs text-muted-foreground">
                  {receiptQuery.data.shop.address}
                </div>
              </div>
              <div className="my-4 border-t border-dashed" />
              {receiptQuery.data.sale.items.map((item) => (
                <div
                  key={item.id}
                  className="mb-2 flex justify-between gap-4 text-sm"
                >
                  <span>
                    {item.productName} × {item.quantity}
                  </span>
                  <span className="tabular-nums">
                    ৳{formatMoney(item.lineTotal)}
                  </span>
                </div>
              ))}
              <div className="my-4 border-t border-dashed" />
              <SummaryRow
                label="Total"
                value={Number(receiptQuery.data.sale.total)}
                strong
              />
              <SummaryRow
                label="Paid"
                value={Number(receiptQuery.data.sale.paid)}
              />
              <SummaryRow
                label="Due"
                value={Number(receiptQuery.data.sale.due)}
              />
            </div>
          )}
          <DialogFooter className="grid grid-cols-3 gap-2 sm:grid-cols-3">
            <Button variant="outline" onClick={() => setReceiptSaleId(null)}>
              New sale
            </Button>
            <Button
              variant="outline"
              disabled={!receiptQuery.data}
              onClick={() =>
                receiptQuery.data &&
                downloadRetailerPosReceipt(receiptQuery.data)
              }
            >
              <Download className="mr-1 h-4 w-4" /> PDF
            </Button>
            <Button
              onClick={() => {
                if (!receiptQuery.data) return;
                const popup = window.open("", "_blank", "width=440,height=720");
                popup?.document.write(receiptHtml(receiptQuery.data));
                popup?.document.close();
                popup?.focus();
                popup?.print();
              }}
            >
              <Printer className="mr-1 h-4 w-4" /> Print
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AdjustmentField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Adjustment;
  onChange: (value: Adjustment) => void;
}) {
  return (
    <div>
      <Label className="mb-1.5 block text-xs">{label}</Label>
      <div className="flex">
        <Select
          value={value.mode}
          onValueChange={(mode: "fixed" | "percentage") =>
            onChange({ ...value, mode })
          }
        >
          <SelectTrigger className="w-20 rounded-r-none px-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="fixed">BDT</SelectItem>
            <SelectItem value="percentage">%</SelectItem>
          </SelectContent>
        </Select>
        <Input
          type="number"
          min="0"
          max={value.mode === "percentage" ? 100 : undefined}
          step="0.01"
          value={value.value || ""}
          onChange={(event) =>
            onChange({ ...value, value: Number(event.target.value || 0) })
          }
          className="rounded-l-none border-l-0"
        />
      </div>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  strong,
  muted,
}: {
  label: string;
  value: number;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between py-0.5",
        strong && "text-base font-semibold",
        muted && "text-muted-foreground",
      )}
    >
      <span>{label}</span>
      <span className="tabular-nums">
        {value < 0 ? "− " : ""}৳{formatMoney(Math.abs(value))}
      </span>
    </div>
  );
}
