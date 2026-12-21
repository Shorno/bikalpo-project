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
  Minus,
  Plus,
  PlusCircle,
  Search,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { toast } from "sonner";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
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
import { authClient } from "@/lib/auth-client";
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

const subscribeToNothing = () => () => {};

function lineKey(line: { variantId: number; saleMode: SaleMode }) {
  return `${line.variantId}:${line.saleMode}`;
}

/** "12 KG cylinder" → "12 KG": the size, as the client's POS layout shows it. */
function variantSize(label: string) {
  const match = label.match(/(\d+(?:\.\d+)?)\s*([a-z]+)/i);
  return match ? `${match[1]} ${match[2].toUpperCase()}` : label;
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

// Order as the client's POS layout shows it (2026-12-20).
const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "online", label: "Online Payment" },
  { value: "bank", label: "Bank" },
] as const;

/** Which seller this POS serves: a retailer's shop or a wholesaler. */
export type PosKind = "shop" | "warehouse";

/**
 * The POS screen, shared by the retailer and the wholesaler (client
 * 2026-12-20, item 20: the same POS rules on both). The wholesaler's money
 * goes into one of its Finance accounts and the sale opens its A4 invoice.
 */
export function OwnerPosScreen({ kind }: { kind: PosKind }) {
  const isWarehouse = kind === "warehouse";
  // Both routers have the same procedures and shapes.
  const api = (isWarehouse
    ? orpc.wholesalerPos
    : orpc.retailerPos) as unknown as typeof orpc.retailerPos;
  const queryClient = useQueryClient();
  // Shop staff roles; a wholesaler owner may do everything here.
  const access = useQuery({
    ...orpc.shopStaff.myAccess.queryOptions(),
    enabled: !isWarehouse,
  });
  const allowed = (
    resource: "shop_pos" | "shop_customers",
    action: "create" | "delete",
  ) =>
    isWarehouse ||
    (access.data
      ? authorizeShopPermission(access.data.permissions, resource, action)
      : false);
  const canCreateSale = allowed("shop_pos", "create");
  const canDeleteHeldCart = allowed("shop_pos", "delete");
  const canCreateCustomer = allowed("shop_customers", "create");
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
  const [paidInput, setPaidInput] = useState("");
  const [note, setNote] = useState("");
  const [activeHeldCartId, setActiveHeldCartId] = useState<number | null>(null);
  const [customerDialog, setCustomerDialog] = useState(false);
  const [customerForm, setCustomerForm] = useState({
    name: "",
    phone: "",
    address: "",
  });
  // The sale's A4 invoice, opened once the sale is done.
  const [invoiceSaleId, setInvoiceSaleId] = useState<number | null>(null);
  // Wholesaler: the Finance account the money goes into.
  const [paymentAccountId, setPaymentAccountId] = useState<number | null>(null);
  // Client POS layout (2026-12-20): a Delivery switch with a charge,
  // filters folded away on phones.
  const [deliveryOn, setDeliveryOn] = useState(false);
  // null = the cost from the products (client 2026-12-21); typing replaces it.
  const [deliveryInput, setDeliveryInput] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const { data: session } = authClient.useSession();
  const checkoutRequestId = useRef<string | null>(null);

  const bootstrapQuery = useQuery(api.getBootstrap.queryOptions({ input: {} }));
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
    api.getCatalog.queryOptions({ input: catalogInput }),
  );
  const customersQuery = useQuery(
    api.searchCustomers.queryOptions({
      input: { search: customerSearch || undefined },
    }),
  );
  const heldQuery = useQuery(api.listHeldCarts.queryOptions({ input: {} }));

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
  // Client POS layout, page 3: after a customer is picked, alert their due.
  const dueAlertedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!selectedCustomer || customerDue === undefined) return;
    if (dueAlertedFor.current === selectedCustomer.id) return;
    dueAlertedFor.current = selectedCustomer.id;
    if (customerDue > 0) {
      toast.warning(
        `${selectedCustomer.name} has BDT ${formatMoney(customerDue)} due`,
      );
    }
  }, [selectedCustomer, customerDue]);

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
  const previewQuery = useQuery({
    ...api.previewSale.queryOptions({
      input: {
        customerId: selectedCustomer?.id,
        items: previewItems,
      },
    }),
    enabled: cart.length > 0,
    placeholderData: keepPreviousData,
  });
  const productDelivery =
    cart.length > 0 ? (previewQuery.data?.productDelivery ?? 0) : 0;
  const deliveryCharge = !deliveryOn
    ? 0
    : deliveryInput === null
      ? productDelivery
      : Math.max(0, Number(deliveryInput) || 0);
  const deliveryPending =
    deliveryOn &&
    deliveryInput === null &&
    (!previewQuery.isSuccess || previewQuery.isPlaceholderData);
  const offer = cart.length > 0 ? previewQuery.data?.offer : null;
  const discountAmount =
    cart.length > 0
      ? Math.min(subtotal, Math.max(0, previewQuery.data?.discount ?? 0))
      : 0;
  const total =
    cart.length > 0
      ? Math.max(0, subtotal - discountAmount) + deliveryCharge
      : 0;
  // The Paid box is back (client 2026-12-21, POS.pdf). An empty box means paid
  // in full. A POS sale still has no due: less than the total can't be
  // completed, and only cash can be more (the change is given back).
  const paid =
    paidInput.trim() === "" ? total : Math.max(0, Number(paidInput) || 0);
  const outstanding = Math.round((total - paid) * 100) / 100;
  const paidProblem =
    cart.length === 0 || outstanding === 0
      ? null
      : outstanding > 0
        ? "POS sales are paid in full. Enter the full amount to complete."
        : paymentMethod !== "cash"
          ? "Bank and online payments can't be more than the total."
          : null;

  // Wholesaler: Cash, Online Payment and Bank each go into one of its Finance
  // accounts of that kind; the default (or first) one is picked.
  const bootstrapAccounts =
    (
      bootstrapQuery.data as
        | {
            paymentAccounts?: Array<{
              id: number;
              name: string;
              isDefault: boolean;
              method: "cash" | "bank" | "online";
            }>;
          }
        | undefined
    )?.paymentAccounts ?? [];
  const methodAccounts = bootstrapAccounts.filter(
    (account) => account.method === paymentMethod,
  );
  const chosenAccountId = methodAccounts.some(
    (account) => account.id === paymentAccountId,
  )
    ? paymentAccountId
    : ((
        methodAccounts.find((account) => account.isDefault) ?? methodAccounts[0]
      )?.id ?? null);

  const resetCart = () => {
    setCart([]);
    setSelectedCustomer(bootstrapQuery.data?.defaultCustomer ?? null);
    setPaymentMethod("cash");
    setTransactionRef("");
    setPaidInput("");
    setNote("");
    setActiveHeldCartId(null);
    setDeliveryOn(false);
    setDeliveryInput(null);
  };

  const createCustomerMutation = useMutation({
    mutationFn: (input: typeof customerForm) => api.createCustomer.call(input),
    onSuccess: ({ customer }) => {
      setSelectedCustomer(customer);
      setCustomerDialog(false);
      setCustomerForm({ name: "", phone: "", address: "" });
      queryClient.invalidateQueries({
        queryKey: api.searchCustomers.key(),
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
      return api.createCustomer.call({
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
        queryKey: api.searchCustomers.key(),
      });
    },
    onError: (error) => toast.error(error.message),
  });

  const holdMutation = useMutation({
    mutationFn: () =>
      api.holdCart.call({
        customerId: selectedCustomer?.id,
        note: note || undefined,
        deliveryCharge,
        items: previewItems,
      }),
    onSuccess: () => {
      toast.success("Cart held without reserving stock");
      resetCart();
      queryClient.invalidateQueries({
        queryKey: api.listHeldCarts.key(),
      });
    },
    onError: (error) => toast.error(error.message),
  });

  const checkoutMutation = useMutation({
    mutationFn: () => {
      checkoutRequestId.current ||= crypto.randomUUID();
      return api.completeSale.call({
        checkoutRequestId: checkoutRequestId.current,
        customerId: selectedCustomer?.id,
        paymentMethod,
        tenderedAmount: paid,
        deliveryCharge,
        transactionRef: transactionRef || undefined,
        note: note || undefined,
        heldCartId: activeHeldCartId ?? undefined,
        items: previewItems,
        ...(isWarehouse ? { paymentAccountId: chosenAccountId } : {}),
      });
    },
    onSuccess: (result) => {
      checkoutRequestId.current = null;
      setInvoiceSaleId(result.saleId);
      resetCart();
      queryClient.invalidateQueries({
        queryKey: api.getCatalog.key(),
      });
      queryClient.invalidateQueries({
        queryKey: api.listHeldCarts.key(),
      });
      queryClient.invalidateQueries({
        queryKey: api.listSales.key(),
      });
      toast.success(`Sale completed · ${result.invoiceNo}`);
    },
    onError: (error) => toast.error(error.message),
  });

  const cancelHeldMutation = useMutation({
    mutationFn: (cartId: number) => api.cancelHeldCart.call({ cartId }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: api.listHeldCarts.key(),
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
    setDeliveryInput(heldDelivery > 0 ? String(heldDelivery) : null);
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
    cart.length > 0 &&
    previewQuery.isSuccess &&
    !previewQuery.isFetching &&
    paidProblem === null &&
    (!isWarehouse || chosenAccountId !== null);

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
  // The browser may already know the session while the server HTML has none,
  // so the name waits until the page has hydrated.
  const hydrated = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  const cashierName = hydrated ? (session?.user?.name ?? "") : "";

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
              BDT {formatMoney(total)}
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
            // Phones: one row, swiped sideways (client 2026-12-21).
            <div className="flex snap-x gap-2 overflow-x-auto sm:grid sm:grid-cols-3 sm:overflow-visible 2xl:grid-cols-4">
              {heldCarts.map((held) => {
                const name =
                  held.customer && !held.customer.isDefault
                    ? held.customer.name
                    : held.heldRef;
                return (
                  <div
                    key={held.id}
                    className="flex w-[calc(50%-0.25rem)] shrink-0 snap-start items-center gap-1 rounded-lg border bg-card py-1 pl-3 pr-1 sm:w-auto"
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
                        BDT {formatMoney(held.total)}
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
              // Phones: four cards (two rows), the rest by swiping sideways, so
              // the sale below stays in view (client 2026-12-21).
              <div
                className={cn(
                  "grid gap-2 sm:grid-cols-3 2xl:grid-cols-4",
                  productCards.length > 4
                    ? "max-sm:snap-x max-sm:auto-cols-[calc(50%-0.25rem)] max-sm:grid-flow-col max-sm:grid-rows-[auto_auto] max-sm:overflow-x-auto"
                    : "grid-cols-2",
                )}
              >
                {productCards.map((card) => (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => addProduct(card)}
                    className="flex min-h-24 snap-start flex-col rounded-lg border bg-card p-3 text-left transition-colors hover:border-foreground/30 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                        BDT {formatMoney(card.price)}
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
            page scrolls. One card in sections split by full-width lines, with
            no boxes inside it. */}
        <aside className="divide-y rounded-xl border bg-card">
          <div className="divide-y">
            <div className="flex min-h-12 items-center justify-between px-4">
              <h2 className="text-sm font-semibold">Order details</h2>
              {cart.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="-mr-2 h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={resetCart}
                >
                  <Trash2 className="size-3.5" /> Clear
                </Button>
              )}
            </div>
            {cart.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                Tap a product to add it.
              </p>
            ) : (
              <div className="divide-y">
                {cart.map((line) => (
                  <div key={lineKey(line)} className="space-y-2 px-4 py-3">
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
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(9.5rem,auto)] items-center gap-2">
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
                      <span className="whitespace-nowrap text-right text-xs font-medium tabular-nums">
                        {line.quantity} {line.unitLabel} / BDT{" "}
                        {formatMoney(line.unitPrice)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4">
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
              {/* The picked customer's due beside the field (client POS
                  layout: "850.00 Due"); nothing when they owe nothing. */}
              {customerDue !== undefined && customerDue > 0 ? (
                <span className="shrink-0 text-right text-sm leading-tight font-medium tabular-nums text-amber-700 dark:text-amber-400">
                  {formatMoney(customerDue)}
                  <span className="block text-xs">Due</span>
                </span>
              ) : null}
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
          </div>

          <div className="space-y-0.5 bg-muted/40 px-4 py-3 text-sm">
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
                    if (!checked) setDeliveryInput(null);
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
                  value={
                    deliveryInput ??
                    (productDelivery > 0 ? String(productDelivery) : "")
                  }
                  onChange={(event) => setDeliveryInput(event.target.value)}
                  placeholder="0.00"
                  aria-label="Delivery charge"
                  className="h-8 w-28 text-right tabular-nums"
                />
              ) : (
                <span className="tabular-nums text-muted-foreground">
                  BDT {formatMoney(0)}
                </span>
              )}
            </div>
            <div className="mt-1 border-t pt-2">
              <SummaryRow label="Total" value={total} strong />
            </div>
          </div>

          <div className="space-y-4 p-4">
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

            {isWarehouse && (
              <div>
                <Label htmlFor="pos-account" className="mb-1.5 block text-xs">
                  Paid into
                </Label>
                {methodAccounts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No{" "}
                    {PAYMENT_METHODS.find(
                      (method) => method.value === paymentMethod,
                    )?.label.toLowerCase()}{" "}
                    account yet. Add one in Finance.
                  </p>
                ) : (
                  <Select
                    value={chosenAccountId ? String(chosenAccountId) : ""}
                    onValueChange={(value) =>
                      setPaymentAccountId(Number(value))
                    }
                  >
                    <SelectTrigger id="pos-account" className="h-9 w-full">
                      <SelectValue placeholder="Pick an account" />
                    </SelectTrigger>
                    <SelectContent>
                      {methodAccounts.map((account) => (
                        <SelectItem key={account.id} value={String(account.id)}>
                          {account.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            {/* Paid | Reference, then the balance (client POS.pdf, 2026-12-21). */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="pos-paid" className="mb-1.5 block text-xs">
                    Paid
                  </Label>
                  <Input
                    id="pos-paid"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={paidInput}
                    onChange={(event) => setPaidInput(event.target.value)}
                    placeholder={formatMoney(total)}
                    aria-describedby="pos-outstanding"
                    className="tabular-nums"
                  />
                </div>
                <div>
                  <Label htmlFor="pos-ref" className="mb-1.5 block text-xs">
                    Reference
                  </Label>
                  <Input
                    id="pos-ref"
                    value={transactionRef}
                    onChange={(event) => setTransactionRef(event.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>
              <div id="pos-outstanding" className="text-sm">
                <div className="flex items-center justify-between">
                  <span>Outstanding Balance</span>
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      outstanding > 0 && "text-amber-700 dark:text-amber-400",
                    )}
                  >
                    {outstanding < 0 ? "− " : ""}BDT{" "}
                    {formatMoney(Math.abs(outstanding))}
                  </span>
                </div>
                {paidProblem ? (
                  <p className="mt-1 text-xs text-destructive">{paidProblem}</p>
                ) : outstanding < 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Give back BDT {formatMoney(-outstanding)} change.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                disabled={
                  !canCreateSale ||
                  cart.length === 0 ||
                  deliveryPending ||
                  holdMutation.isPending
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

      {/* The client A4 invoice used everywhere else (2026-12-15). */}
      <InvoicePreviewDialog
        invoiceId={null}
        posSaleId={invoiceSaleId}
        onClose={() => setInvoiceSaleId(null)}
      />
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
        {value < 0 ? "− " : ""}BDT {formatMoney(Math.abs(value))}
      </span>
    </div>
  );
}
