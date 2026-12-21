"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  MapPin,
  Package,
  Search,
  ShoppingCart,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useDeliveryChoice } from "@/components/checkout/checkout-form-state";
import {
  formatTaka,
  SaleHeader,
  SaleLines,
  SaleTotals,
} from "@/components/checkout/sale-cart";
import { WarehouseFollowButton } from "@/components/features/warehouse/warehouse-follow-button";
import {
  type WarehouseCylinderSaleMode,
  WarehouseProductCardSkeleton,
} from "@/components/features/warehouse/warehouse-product-card";
import { WarehouseProductGrid } from "@/components/features/warehouse/warehouse-product-grid";
import { CustomerPreviewBanner } from "@/components/storefront/customer-preview-banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useWarehouseStoreCart,
  useWarehouseStoreQuote,
  type WarehouseStoreCart,
} from "@/hooks/use-warehouse-store-cart";
import {
  getWarehouseStoreDashboardUrl,
  isCustomerStorefrontPreview,
} from "@/lib/customer-storefront-preview";
import {
  mergeWarehouseStorefrontCart,
  updateWarehouseStorefrontCartQuantity,
  type WarehouseStorefrontCartItem,
  warehouseCartLineKey,
} from "@/lib/warehouse-storefront-cart";
import { orpc } from "@/utils/orpc";

export default function WarehouseStorefrontPage() {
  const { slug } = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  // The warehouse owner previewing their own storefront from My Store.
  const previewMode = isCustomerStorefrontPreview(searchParams.get("preview"));

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const store = useWarehouseStoreCart(slug);
  const { cart, save, isRetailer, sessionPending } = store;
  const gridMode: "default" | "retailer" | "w2w" | "view-only" | "preview" =
    previewMode
      ? "preview"
      : (store.orderMode ??
        (store.viewMode === "view-only" ? "view-only" : "default"));
  const hasCartAccess = gridMode === "w2w" || gridMode === "retailer";

  // New and Exchange of the same variant are separate lines.
  const addToCart = (item: any) => {
    const moq = Number(item.moq || 1);
    const variantId = item.selectedVariant?.variantId || item.id;
    const inventoryId = item.inventoryId || item.id;
    const canExchange = Boolean(
      isRetailer && (item.canExchange || item.selectedVariant?.canExchange),
    );
    const cylinderSaleMode: WarehouseCylinderSaleMode = canExchange
      ? item.cylinderSaleMode === "new"
        ? "new"
        : "exchange"
      : "new";
    const cartItem: Omit<WarehouseStorefrontCartItem, "quantity"> = {
      variantId,
      inventoryId,
      productName: item.name,
      image: item.image || "",
      sku: item.sku || "",
      unitLabel: item.unit || "Unit",
      price: item.pricePerUnit || "0",
      fulfillmentMode: item.selectedVariant?.fulfillmentMode,
      supplyMode: item.selectedVariant?.fulfillmentMode,
      targetVariantId: item.selectedVariant?.targetVariantId ?? null,
      canExchange,
      cylinderSaleMode,
    };
    const sameLine = (entry: WarehouseStorefrontCartItem) =>
      warehouseCartLineKey(entry.variantId, entry.cylinderSaleMode) ===
      warehouseCartLineKey(variantId, cylinderSaleMode);
    const existing = cart.some(sameLine);
    const nextCart = mergeWarehouseStorefrontCart(cart, cartItem, moq, 1);
    save(nextCart);
    toast.success(
      existing
        ? `Updated ${item.name} quantity to ${nextCart.find(sameLine)?.quantity}`
        : `Added ${item.name} to cart`,
    );
  };

  const updateQuantity = (
    variantId: number,
    delta: number,
    cylinderSaleMode: WarehouseCylinderSaleMode = "new",
  ) =>
    save(
      updateWarehouseStorefrontCartQuantity(
        cart,
        variantId,
        delta,
        cylinderSaleMode,
      ),
    );

  // Fetch storefront details
  const {
    data: warehouse,
    isLoading: warehouseLoading,
    error: warehouseError,
  } = useQuery(
    orpc.warehouse.getStorefrontBySlug.queryOptions({
      input: { slug },
    }),
  );

  // Fetch categories
  const { data: categoriesData } = useQuery(
    orpc.warehouse.getStorefrontCategories.queryOptions({
      input: { slug },
    }),
  );

  // Fetch products
  const { data: productsData, isLoading: productsLoading } = useQuery(
    orpc.warehouse.getStorefrontProducts.queryOptions({
      input: {
        slug,
        category: selectedCategory || undefined,
        search: search || undefined,
        page: String(page),
        limit: "12",
      },
    }),
  );

  if (warehouseLoading || sessionPending) {
    return (
      <div className="min-h-screen bg-zinc-50/50">
        <div className="bg-white border-b border-zinc-200">
          <div className="site-container px-4 py-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <Skeleton className="w-16 h-16 rounded-xl shrink-0" />
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3 flex-wrap">
                    <Skeleton className="h-8 w-48 md:w-64" />
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                  <div className="flex flex-wrap items-center gap-4 mt-2.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="site-container px-4 py-6">
          <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
            <Skeleton className="h-11 w-full rounded-lg" />
            <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-4">
              <Skeleton className="h-8 w-16 rounded-lg" />
              <Skeleton className="h-8 w-20 rounded-lg" />
              <Skeleton className="h-8 w-24 rounded-lg" />
              <Skeleton className="h-8 w-16 rounded-lg" />
            </div>
          </div>
        </div>

        <div className="site-container px-4 pb-16">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <WarehouseProductCardSkeleton key={i} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (warehouseError || !warehouse) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <AlertCircle className="w-12 h-12 text-red-400 mb-4" />
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          Warehouse Not Found
        </h1>
        <p className="text-gray-600">
          This warehouse does not exist or is no longer available.
        </p>
      </div>
    );
  }

  const categories = categoriesData?.categories || [];
  const products = productsData?.products || [];
  const pagination = productsData?.pagination;

  return (
    <div className="min-h-screen bg-zinc-50/50">
      {previewMode && (
        <CustomerPreviewBanner
          audience="shop_owner"
          backHref={getWarehouseStoreDashboardUrl()}
        />
      )}
      {/* Warehouse Header */}
      <div className="bg-white border-b border-zinc-200">
        <div className="site-container px-4 py-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-16 h-16 overflow-hidden bg-zinc-100 rounded-xl flex items-center justify-center shrink-0 border border-zinc-200">
                {warehouse.image ? (
                  <img
                    src={warehouse.image}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  <Warehouse className="w-7 h-7 text-zinc-700" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-2xl md:text-[28px] font-semibold tracking-tight text-zinc-900 truncate">
                    {warehouse.warehouseName || warehouse.name}
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                    <BadgeCheck className="w-3.5 h-3.5" />
                    Verified
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-2 text-sm text-zinc-500">
                  {warehouse.warehouseAddress && (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-4 h-4 text-zinc-400 shrink-0" />
                      <span className="truncate">
                        {warehouse.warehouseAddress}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Package className="w-4 h-4 text-zinc-400" />
                    <span className="text-zinc-800 font-medium tabular-nums">
                      {warehouse.productCount}
                    </span>
                    <span>products available</span>
                  </div>
                </div>
              </div>
            </div>
            <WarehouseFollowButton
              warehouseId={warehouse.id}
              className="shrink-0"
            />
          </div>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="site-container px-4 py-6">
        <div className="space-y-6">
          {/* Search & Filter Bar */}
          <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
              <Input
                placeholder="Search products..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-10 h-11 border-zinc-200 focus-visible:ring-zinc-900/10 focus-visible:border-zinc-400 rounded-lg bg-zinc-50/50 text-sm"
              />
            </div>

            {/* Category Tabs */}
            {categories.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-4">
                <span className="text-xs font-medium text-zinc-400 mr-0.5">
                  Categories
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null);
                    setPage(1);
                  }}
                  className={`h-8 px-3 inline-flex items-center rounded-lg border text-xs font-medium transition-colors ${
                    selectedCategory === null
                      ? "bg-zinc-900 text-white border-zinc-900"
                      : "border-zinc-200 text-zinc-600 bg-white hover:bg-zinc-50"
                  }`}
                >
                  All
                </button>
                {categories.map((cat) => {
                  const active = selectedCategory === cat.slug;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.slug);
                        setPage(1);
                      }}
                      className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border text-xs font-medium transition-colors ${
                        active
                          ? "bg-zinc-900 text-white border-zinc-900"
                          : "border-zinc-200 text-zinc-600 bg-white hover:bg-zinc-50"
                      }`}
                    >
                      {cat.name}
                      <span
                        className={`tabular-nums ${
                          active ? "text-white/60" : "text-zinc-400"
                        }`}
                      >
                        {cat.productCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <WarehouseProductGrid
            products={products}
            isLoading={productsLoading}
            warehouseSlug={slug}
            detailBasePath={`/w/${encodeURIComponent(slug)}/products`}
            pagination={pagination}
            onPageChange={setPage}
            mode={gridMode}
            cart={cart}
            onAddToCart={addToCart}
            onUpdateQuantity={updateQuantity}
          />
        </div>
      </div>

      {hasCartAccess && cart.length > 0 && (
        <StoreCartDrawer slug={slug} store={store} />
      )}
    </div>
  );
}

/** The cart button and its drawer: products and Check Out only (item 17). */
function StoreCartDrawer({
  slug,
  store,
}: {
  slug: string;
  store: WarehouseStoreCart;
}) {
  const [open, setOpen] = useState(false);
  const [delivery, setDelivery] = useDeliveryChoice();
  const { query, totals } = useWarehouseStoreQuote(slug, store, {
    delivery,
    paymentPlan: "pay_later",
  });
  const settings = query.data?.configuration;

  return (
    <div className="fixed bottom-6 right-6 z-50">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button className="h-12 gap-3 rounded-full px-5 shadow-lg">
            <ShoppingCart className="size-5" aria-hidden="true" />
            <span className="tabular-nums">
              {store.units} · {formatTaka(totals.subtotal)}
            </span>
          </Button>
        </SheetTrigger>
        <SheetContent
          side="right"
          className="flex h-full flex-col gap-0 p-0 data-[side=right]:w-full sm:max-w-md"
        >
          <SheetHeader className="border-b px-4 py-3 pr-12">
            <SheetTitle>Cart</SheetTitle>
            <SheetDescription className="sr-only">
              Review the products in your cart and continue to checkout.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 divide-y overflow-y-auto">
            <div className="px-4 py-3">
              <SaleHeader lines={store.lines} onClear={store.actions.onClear} />
            </div>
            <SaleLines lines={store.lines} actions={store.actions} />
          </div>
          <footer className="border-t pb-[env(safe-area-inset-bottom)]">
            <SaleTotals
              totals={totals}
              delivery={{
                on: delivery,
                onChange: setDelivery,
                canSwitch:
                  !settings ||
                  (settings.allowCourier && settings.allowSelfPickup),
              }}
              updating={query.isFetching}
            />
            {query.error ? (
              <p className="px-4 pt-3 text-sm text-destructive" role="alert">
                {query.error.message}
              </p>
            ) : null}
            <div className="p-4">
              <Button className="h-11 w-full" asChild>
                <Link href={`/w/${encodeURIComponent(slug)}/checkout`}>
                  <ArrowRight className="size-4" aria-hidden="true" />
                  Check Out
                </Link>
              </Button>
            </div>
          </footer>
        </SheetContent>
      </Sheet>
    </div>
  );
}
