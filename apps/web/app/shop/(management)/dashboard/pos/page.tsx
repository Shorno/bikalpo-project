"use client";

import { authorizeShopPermission } from "@bikalpo-project/auth/shop-permissions";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Check,
  ChevronDown,
  ChevronsUpDown,
  Clock,
  Download,
  Minus,
  Plus,
  PlusCircle,
  Printer,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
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
import { Switch } from "@/components/ui/switch";
import { useShopMyAccess } from "@/hooks/use-shop-staff-api";
import { authClient } from "@/lib/auth-client";
import { downloadRetailerPosReceipt } from "@/lib/retailer-pos-receipt";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

/** New, or Exchange: the customer hands over an empty cylinder (item 18). */
type SaleMode = "new" | "exchange";

type CartLine = {
  variantId: number;
  saleMode: SaleMode;
  productId: number;
  productName: string;
  variantLabel: string;
  productCode?: string | null;
  unitLabel: string;
  availableQty: number;
  unitPrice: number;
  quantity: number;
};

const SALE_MODE_LABEL: Record<SaleMode, string> = {
  new: "New",
  exchange: "Exchange",
};

/** The catalog row as one card: a cylinder that can be exchanged gets two. */
type ProductCard = {
  key: string;
  saleMode: SaleMode;
  price: number;
  variant: any;
};

function lineKey(line: { variantId: number; saleMode: SaleMode }) {
  return `${line.variantId}:${line.saleMode}`;
}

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

// Type, Category and Subcategory only (client 2026-12-20); search covers
// brand and size.
const emptyFilters = {
  typeId: "all",
  categoryId: "all",
  subCategoryId: "all",
};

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
  <div class="rule"></div><table>${sale.items.map((item: any) => `<tr><td>${item.productName}${item.saleMode === "exchange" ? " - Exchange" : ""}<br><span class="muted">${item.quantity} ${item.unitLabel} × BDT ${formatMoney(item.unitPrice)}</span></td><td class="right">${formatMoney(item.lineTotal)}</td></tr>`).join("")}</table>
  <div class="rule"></div><table><tr><td>Subtotal</td><td class="right">BDT ${formatMoney(sale.subtotal)}</td></tr><tr><td>Discount</td><td class="right">− BDT ${formatMoney(sale.discount)}</td></tr><tr><td>VAT</td><td class="right">BDT ${formatMoney(sale.tax)}</td></tr>${Number(sale.deliveryCharge) > 0 ? `<tr><td>Delivery</td><td class="right">BDT ${formatMoney(sale.deliveryCharge)}</td></tr>` : ""}<tr class="total"><td>Total</td><td class="right">BDT ${formatMoney(sale.total)}</td></tr><tr><td>Paid</td><td class="right">BDT ${formatMoney(sale.paid)}</td></tr></table>
  <div class="rule"></div><div class="center muted">Counter sale · Served by ${sale.soldBy?.name || detail.shop.ownerName}</div></body></html>`;
}

// Order as the client's POS layout shows it (2026-12-20).
const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "online", label: "Online Payment" },
  { value: "bank", label: "Bank" },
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
  const [paymentMethod, setPaymentMethod] = useState<
    "cash" | "bank" | "online"
  >("cash");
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
  // Client POS layout (2026-12-20): a Delivery switch with a charge,
  // filters folded away on phones.
  const [deliveryOn, setDeliveryOn] = useState(false);
  const [deliveryInput, setDeliveryInput] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const { data: session } = authClient.useSession();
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
  // The picked customer's due, the same figure as their Contacts page
  // (client 2026-12-20: show only the due beside the customer).
  const customerDueQuery = useQuery({
    queryKey: ["retailer-pos-customer-due", selectedCustomer?.id],
    queryFn: () =>
      orpc.customerPage.detail.call({ key: `pos:${selectedCustomer?.id}` }),
    enabled: Boolean(selectedCustomer?.id && !selectedCustomer.isDefault),
    select: (data) => data.summary.due,
    retry: false,
  });
  const customerDue =
    selectedCustomer && !selectedCustomer.isDefault
      ? customerDueQuery.data
      : undefined;

  // No manual discount or VAT (client 2026-12-20): the discount is the best
  // automatic offer, worked out by the server; VAT is 0 for now.
  const previewItems = cart.map(
    ({ variantId, quantity, unitPrice, saleMode }) => ({
      variantId,
      quantity,
      expectedUnitPrice: unitPrice,
      saleMode,
    }),
  );
  const deliveryCharge = deliveryOn
    ? Math.max(0, Number(deliveryInput) || 0)
    : 0;
  const previewQuery = useQuery({
    ...orpc.retailerPos.previewSale.queryOptions({
      input: {
        customerId: selectedCustomer?.id,
        deliveryCharge,
        items: previewItems,
      },
    }),
    enabled: cart.length > 0,
    placeholderData: keepPreviousData,
  });
  const offer = cart.length > 0 ? previewQuery.data?.offer : null;
  const discountAmount =
    cart.length > 0
      ? Math.min(subtotal, Math.max(0, previewQuery.data?.discount ?? 0))
      : 0;
  const total =
    cart.length > 0
      ? Math.max(0, subtotal - discountAmount) + deliveryCharge
      : 0;
  // POS sales are always paid in full (client 2026-12-20): no Paid box, no
  // due, no change; the total is what is paid.

  const resetCart = () => {
    setCart([]);
    setSelectedCustomer(bootstrapQuery.data?.defaultCustomer ?? null);
    setPaymentMethod("cash");
    setTransactionRef("");
    setNote("");
    setActiveHeldCartId(null);
    setDeliveryOn(false);
    setDeliveryInput("");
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
        note: note || undefined,
        deliveryCharge,
        items: previewItems,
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
        tenderedAmount: total,
        deliveryCharge,
        transactionRef:
          paymentMethod === "cash" ? undefined : transactionRef || undefined,
        note: note || undefined,
        heldCartId: activeHeldCartId ?? undefined,
        items: previewItems,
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

  // New and Exchange lines of one cylinder share its stock.
  const otherModeQty = (lines: CartLine[], key: string, variantId: number) =>
    lines
      .filter((line) => line.variantId === variantId && lineKey(line) !== key)
      .reduce((sum, line) => sum + line.quantity, 0);

  const addProduct = (card: ProductCard) => {
    setCart((current) => {
      const { variant } = card;
      const used = current
        .filter((line) => line.variantId === variant.variantId)
        .reduce((sum, line) => sum + line.quantity, 0);
      if (used + 1 > variant.availableQty) {
        toast.error("No more stock is available");
        return current;
      }
      const existing = current.find((line) => lineKey(line) === card.key);
      if (existing) {
        return current.map((line) =>
          lineKey(line) === card.key
            ? { ...line, quantity: line.quantity + 1 }
            : line,
        );
      }
      return [
        ...current,
        {
          ...variant,
          saleMode: card.saleMode,
          unitPrice: card.price,
          quantity: 1,
        },
      ];
    });
  };

  const updateQuantity = (key: string, next: number) => {
    setCart((current) =>
      current
        .map((line) =>
          lineKey(line) === key
            ? {
                ...line,
                quantity: Math.min(
                  line.availableQty -
                    otherModeQty(current, key, line.variantId),
                  Math.max(0, next),
                ),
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
      const saleMode: SaleMode =
        item.saleMode === "exchange" && current.exchangePrice !== null
          ? "exchange"
          : "new";
      restored.push({
        ...current,
        saleMode,
        unitPrice:
          saleMode === "exchange"
            ? (current.exchangePrice ?? current.unitPrice)
            : current.unitPrice,
        quantity: Number(item.quantity),
      });
    }
    setCart(restored);
    setNote(held.cartData.note ?? "");
    const heldDelivery = Number(held.cartData.deliveryCharge ?? 0);
    setDeliveryOn(heldDelivery > 0);
    setDeliveryInput(heldDelivery > 0 ? String(heldDelivery) : "");
    setSelectedCustomer(
      held.customer ?? bootstrapQuery.data?.defaultCustomer ?? null,
    );
    setActiveHeldCartId(held.id);
    toast.info("Held Cart restored with current prices and stock");
  };

  const setFilter = (key: keyof typeof filters, value: string) => {
    const order = ["typeId", "categoryId", "subCategoryId"] as const;
    const index = order.indexOf(key);
    setFilters((current) => ({
      ...current,
      ...Object.fromEntries(
        order.slice(index + 1).map((child) => [child, "all"]),
      ),
      [key]: value,
    }));
  };

  // Wait for the offer preview so the total paid matches the server's.
  const canComplete =
    cart.length > 0 && previewQuery.isSuccess && !previewQuery.isFetching;

  // Plain dashboard styling (2026-12-20): app tokens, no custom palette, no
  // hero, flat cards; no SKU anywhere (Product ID replaced it). Layout per the
  // client's POS document (2026-12-20).
  const heldCarts = heldQuery.data?.carts ?? [];
  const variants = catalogQuery.data?.variants ?? [];
  // One card per size and sale type (client POS.pdf): New, then Exchange.
  const productCards: ProductCard[] = variants.flatMap((variant) => [
    {
      key: `${variant.variantId}:new`,
      saleMode: "new" as const,
      price: variant.unitPrice,
      variant,
    },
    ...(variant.exchangePrice !== null
      ? [
          {
            key: `${variant.variantId}:exchange`,
            saleMode: "exchange" as const,
            price: variant.exchangePrice,
            variant,
          },
        ]
      : []),
  ]);
  const activeFilters = Object.values(filters).filter(
    (value) => value !== "all",
  ).length;
  const cashierName = session?.user?.name ?? "";

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight">POS</h1>
          {cashierName && (
            <p className="truncate text-sm text-muted-foreground">
              {cashierName}
            </p>
          )}
        </div>
        <div className="flex items-start gap-5 text-right">
          <span className="inline-flex items-center gap-1.5 pt-1 text-sm text-muted-foreground">
            <Clock className="size-4" />
            {heldCarts.length} held
          </span>
          <div>
            <p className="text-xs text-muted-foreground">Total Amount</p>
            <p className="text-lg font-semibold tabular-nums">
              ৳{formatMoney(total)}
            </p>
          </div>
        </div>
      </header>

      <main className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_400px] xl:items-start">
        <section className="min-w-0 space-y-4">
          <div className="space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search product"
                  className="h-10 pl-10"
                />
              </div>
              {/* Phones: filters stay folded until opened (client doc). */}
              <Button
                type="button"
                variant="outline"
                className="h-10 md:hidden"
                aria-expanded={filtersOpen}
                aria-label="Filters"
                onClick={() => setFiltersOpen((open) => !open)}
              >
                <SlidersHorizontal className="size-4" />
                {activeFilters > 0 && (
                  <span className="tabular-nums">{activeFilters}</span>
                )}
                <ChevronDown
                  className={cn(
                    "size-4 transition-transform",
                    filtersOpen && "rotate-180",
                  )}
                />
              </Button>
            </div>
            <div
              className={cn(
                "grid grid-cols-2 gap-2 md:grid-cols-3",
                !filtersOpen && "max-md:hidden",
              )}
            >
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
                    "Sub-category",
                    catalogQuery.data?.options.subCategories,
                  ],
                ] as const
              ).map(([key, label, options]) => (
                <Select
                  key={key}
                  value={filters[key]}
                  onValueChange={(value) => setFilter(key, value)}
                >
                  <SelectTrigger className="h-9 w-full text-sm">
                    <SelectValue placeholder={label} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{label}</SelectItem>
                    {options?.map((option) => (
                      <SelectItem key={option.id} value={String(option.id)}>
                        {option.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ))}
              {activeFilters > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setFilters(emptyFilters)}
                  className="h-9 justify-start px-2 text-xs md:col-span-3 md:w-fit"
                >
                  <X className="size-3.5" /> Clear filters
                </Button>
              )}
            </div>
          </div>

          {heldCarts.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
              {heldCarts.map((held) => {
                const name =
                  held.customer && !held.customer.isDefault
                    ? held.customer.name
                    : held.heldRef;
                return (
                  <div
                    key={held.id}
                    className="flex items-center gap-1 rounded-lg border bg-card py-1 pl-3 pr-1"
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 py-1.5 text-left"
                      onClick={() => restoreHeldCart(held)}
                    >
                      <span className="block truncate text-sm font-medium">
                        {name}
                      </span>
                      <span className="block text-xs tabular-nums text-muted-foreground">
                        ৳{formatMoney(held.total)}
                      </span>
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
                );
              })}
            </div>
          )}

          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-sm font-semibold">Available Stock</h2>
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
                {productCards.map((card) => (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => addProduct(card)}
                    className="flex min-h-24 flex-col rounded-lg border bg-card p-3 text-left transition-colors hover:border-foreground/30 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="line-clamp-2 text-sm font-medium leading-snug">
                      {card.variant.productName}
                    </span>
                    <span className="mt-0.5 truncate text-xs text-muted-foreground">
                      {SALE_MODE_LABEL[card.saleMode]} ·{" "}
                      {variantSize(card.variant.variantLabel)}
                    </span>
                    <span className="mt-auto flex items-center justify-between gap-2 pt-3">
                      <span className="whitespace-nowrap text-sm font-semibold tabular-nums">
                        ৳{formatMoney(card.price)}
                      </span>
                      <PlusCircle className="size-5 shrink-0 text-muted-foreground" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* No scroll of its own (client 2026-12-20): the cart grows and the
            page scrolls. */}
        <aside className="space-y-4 rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">Order details</h2>

          <div className="rounded-lg border">
            <div className="flex items-center justify-between border-b px-3 py-2">
              <span className="inline-flex items-center gap-2 text-sm font-medium">
                <ShoppingCart className="size-4" /> Current sale
              </span>
              {cart.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={resetCart}
                >
                  <Trash2 className="size-3.5" /> Clear
                </Button>
              )}
            </div>
            {cart.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                Tap a product to add it.
              </p>
            ) : (
              <div className="divide-y">
                {cart.map((line) => (
                  <div key={lineKey(line)} className="space-y-2 px-3 py-2.5">
                    <div className="flex items-start gap-2">
                      <span className="min-w-0 flex-1 text-sm font-medium leading-snug">
                        {line.productName} - {SALE_MODE_LABEL[line.saleMode]}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {variantSize(line.variantLabel)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${line.productName}`}
                        className="-mr-1 -mt-0.5 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        onClick={() => updateQuantity(lineKey(line), 0)}
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                      <span className="truncate text-xs tabular-nums text-muted-foreground">
                        {line.productCode ?? ""}
                      </span>
                      <div className="flex items-center rounded-md border">
                        <button
                          type="button"
                          aria-label={`One less ${line.productName}`}
                          className="p-1.5 hover:bg-muted"
                          onClick={() =>
                            updateQuantity(lineKey(line), line.quantity - 1)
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
                            updateQuantity(lineKey(line), line.quantity + 1)
                          }
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                      <span className="text-right text-xs tabular-nums text-muted-foreground">
                        {line.quantity} {line.unitLabel} / ৳
                        {formatMoney(line.unitPrice)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center gap-2">
              <Popover
                open={customerPickerOpen}
                onOpenChange={setCustomerPickerOpen}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={customerPickerOpen}
                    aria-label="Customer"
                    className="h-10 min-w-0 flex-1 justify-between font-normal"
                  >
                    <span
                      className={cn(
                        "truncate",
                        (!selectedCustomer || selectedCustomer.isDefault) &&
                          "text-muted-foreground",
                      )}
                    >
                      {selectedCustomer && !selectedCustomer.isDefault
                        ? `${selectedCustomer.name}${selectedCustomer.phone ? ` · ${selectedCustomer.phone}` : ""}`
                        : "Enter name or phone number"}
                    </span>
                    <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-(--radix-popover-trigger-width) min-w-72 p-0"
                  align="start"
                >
                  <Command shouldFilter={false}>
                    <CommandInput
                      placeholder="Search name or phone"
                      value={customerSearch}
                      onValueChange={setCustomerSearch}
                    />
                    <CommandList>
                      <CommandEmpty>No customer found.</CommandEmpty>
                      <CommandGroup>
                        {customersQuery.data?.customers.map((customer) => (
                          <CommandItem
                            key={customer.key}
                            value={customer.key}
                            onSelect={() => {
                              selectCustomerMutation.mutate(customer);
                              setCustomerPickerOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                "size-4",
                                selectedCustomer &&
                                  customer.key === `pos:${selectedCustomer.id}`
                                  ? "opacity-100"
                                  : "opacity-0",
                              )}
                            />
                            <span className="min-w-0 flex-1 truncate">
                              {customer.name}
                              {customer.phone ? ` · ${customer.phone}` : ""}
                            </span>
                            {customer.source === "online" && (
                              <span className="text-xs text-muted-foreground">
                                Online
                              </span>
                            )}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-10 shrink-0"
                aria-label="Add customer"
                disabled={!canCreateCustomer}
                onClick={() => setCustomerDialog(true)}
              >
                <UserPlus className="size-4" />
              </Button>
            </div>
            {customerDue !== undefined && (
              <div
                className={cn(
                  "mt-2 flex items-center justify-between rounded-md px-3 py-2 text-sm",
                  customerDue > 0
                    ? "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                    : "text-muted-foreground",
                )}
              >
                <span>
                  {customerDue > 0 ? "This customer has a due" : "No due"}
                </span>
                {customerDue > 0 && (
                  <span className="font-medium tabular-nums">
                    ৳{formatMoney(customerDue)} Due
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="space-y-0.5 border-y py-3 text-sm">
            <SummaryRow label="Sub-total" value={subtotal} />
            <SummaryRow label="Discount" value={-discountAmount} muted />
            {offer && (
              <p className="text-xs text-muted-foreground">
                Offer: {offer.name}
              </p>
            )}
            <SummaryRow label="VAT" value={0} muted />
            <div className="flex min-h-8 items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2">
                <span>Delivery</span>
                <Switch
                  checked={deliveryOn}
                  onCheckedChange={(checked) => {
                    setDeliveryOn(checked);
                    if (!checked) setDeliveryInput("");
                  }}
                  aria-label="Delivery"
                />
              </label>
              {deliveryOn ? (
                <Input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="decimal"
                  value={deliveryInput}
                  onChange={(event) => setDeliveryInput(event.target.value)}
                  placeholder="0.00"
                  aria-label="Delivery charge"
                  className="h-8 w-28 text-right tabular-nums"
                />
              ) : (
                <span className="tabular-nums text-muted-foreground">
                  ৳{formatMoney(0)}
                </span>
              )}
            </div>
            <div className="mt-1 border-t pt-2">
              <SummaryRow label="Total" value={total} strong />
            </div>
          </div>

          <div>
            <Label className="mb-1.5 block text-xs">Payment method</Label>
            {/* Cash, Online Payment, Bank; Cash by default (client 2026-12-20). */}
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

          {/* A transaction number only for Bank and Online Payment. */}
          {paymentMethod !== "cash" && (
            <div>
              <Label htmlFor="pos-ref" className="mb-1.5 block text-xs">
                Reference
              </Label>
              <Input
                id="pos-ref"
                value={transactionRef}
                onChange={(event) => setTransactionRef(event.target.value)}
                placeholder="Transaction number (optional)"
              />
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
        </aside>
      </main>

      <Dialog open={customerDialog} onOpenChange={setCustomerDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add POS Customer</DialogTitle>
            <DialogDescription>
              Name and phone, so the sale is saved under this customer.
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
                    {item.productName}
                    {item.saleMode === "exchange" ? " - Exchange" : ""} ×{" "}
                    {item.quantity}
                  </span>
                  <span className="tabular-nums">
                    ৳{formatMoney(item.lineTotal)}
                  </span>
                </div>
              ))}
              <div className="my-4 border-t border-dashed" />
              {Number(receiptQuery.data.sale.deliveryCharge) > 0 && (
                <SummaryRow
                  label="Delivery"
                  value={Number(receiptQuery.data.sale.deliveryCharge)}
                />
              )}
              <SummaryRow
                label="Total"
                value={Number(receiptQuery.data.sale.total)}
                strong
              />
              <SummaryRow
                label="Paid"
                value={Number(receiptQuery.data.sale.paid)}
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
