"use client";

import { format } from "date-fns";
import { Heart, Minus, Plus, Store, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useFollowedStores,
  useRemoveSavedItem,
  useSavedItems,
  useSetShopFollow,
  useUpdateSavedItem,
} from "@/hooks/use-customer-api";
import { useCart } from "@/hooks/use-orpc-cart";
import { getCartItemProductHref } from "@/lib/retailer-storefront-url";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/utils/currency";

const SAVED_LINE_COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_6.5rem_5.75rem] gap-2";

type SavedTab = "saved" | "followed";

function tabFromSearch(value: string | null): SavedTab {
  return value === "followed" ? "followed" : "saved";
}

/** Saved products and followed stores, as two tabs of one page. */
export function SavedItemsClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tab = tabFromSearch(searchParams.get("tab"));

  const setTab = (next: string) => {
    const href =
      next === "followed" ? "/account/saved?tab=followed" : "/account/saved";
    router.replace(href, { scroll: false });
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Saved Items</h1>
      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <TabsList className="h-10 w-full justify-start sm:w-fit">
          <TabsTrigger value="saved" className="px-4">
            Saved Items
          </TabsTrigger>
          <TabsTrigger value="followed" className="px-4">
            Followed Stores
          </TabsTrigger>
        </TabsList>
        <TabsContent value="saved">
          <SavedItemsList />
        </TabsContent>
        <TabsContent value="followed">
          <FollowedStoresList />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SavedItemsList() {
  const { data, isLoading, isError } = useSavedItems();

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton key={index} className="h-36 w-full" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <p className="py-12 text-center text-red-600">
        Failed to load saved items
      </p>
    );
  }

  const items = data?.items ?? [];
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Heart}
        title="No saved items yet"
        body="Save a product from its page and it will wait here until you add it to the cart."
        href="/products"
        action="Browse products"
      />
    );
  }

  return (
    <div className="space-y-3">
      <div
        className={cn(SAVED_LINE_COLUMNS, "px-4 text-xs text-muted-foreground")}
        aria-hidden="true"
      >
        <span>Product</span>
        <span className="pl-2.5">Variant</span>
        <span className="pr-6 text-right">Rate</span>
      </div>
      {items.map((item) => (
        <SavedItemCard key={item.id} item={item} />
      ))}
    </div>
  );
}

type SavedItem = NonNullable<
  ReturnType<typeof useSavedItems>["data"]
>["items"][number];

function SavedItemCard({ item }: { item: SavedItem }) {
  const { addItem } = useCart();
  const updateItem = useUpdateSavedItem();
  const removeItem = useRemoveSavedItem();
  const [quantity, setQuantity] = useState(item.quantity);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    setQuantity(item.quantity);
  }, [item.quantity]);
  const href = getCartItemProductHref({
    shopSlug: item.shopSlug,
    productSlug: item.slug,
    categorySlug: item.categorySlug,
  });
  const step = Math.max(1, item.orderIncrement);
  const min = Math.max(1, item.orderMin);
  const max = item.orderMax ?? Number.POSITIVE_INFINITY;

  const changeQuantity = (next: number) => {
    if (next < min || next > max || next === quantity) return;
    setQuantity(next);
    updateItem.mutate(
      { id: item.id, quantity: next },
      { onError: () => setQuantity(item.quantity) },
    );
  };

  const changeSize = (variantId: number) => {
    if (variantId === item.variantId) return;
    updateItem.mutate({ id: item.id, variantId });
  };

  const changeSaleMode = (mode: "new" | "exchange") => {
    if (mode === item.cylinderSaleMode) return;
    updateItem.mutate({ id: item.id, cylinderSaleMode: mode });
  };

  const handleAddToCart = async () => {
    setAdding(true);
    try {
      await addItem(
        item.productId,
        quantity,
        item.variantId ?? undefined,
        item.shopId ?? undefined,
        item.purchaseMode,
        item.cylinderSaleMode,
        {
          name: item.productName,
          image: item.image,
          size: item.size,
          price: item.price,
          exchange: null,
        },
      );
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
        <p className="text-sm text-zinc-600">
          Added on {format(new Date(item.createdAt), "yyyy-MM-dd hh:mm a")}
        </p>
        <Button
          type="button"
          onClick={() => {
            void handleAddToCart();
          }}
          disabled={adding || !item.inStock}
        >
          {item.inStock ? "Add to cart" : "Unavailable"}
        </Button>
      </div>
      <div className="space-y-2 px-4 py-3">
        <div className={cn(SAVED_LINE_COLUMNS, "items-start")}>
          <div className="min-w-0">
            <Link
              href={href}
              className="text-sm font-medium leading-snug hover:underline"
            >
              {item.productName}
            </Link>
            {item.shopName ? (
              <p className="truncate text-xs text-muted-foreground">
                {item.shopName}
              </p>
            ) : null}
          </div>
          {(item.sizeOptions?.length ?? 0) > 1 && item.variantId != null ? (
            <Select
              value={String(item.variantId)}
              onValueChange={(value) => changeSize(Number(value))}
              disabled={updateItem.isPending}
            >
              <SelectTrigger
                size="sm"
                className="-mt-1 w-full text-xs"
                aria-label={`Size of ${item.productName}`}
              >
                <SelectValue placeholder={item.size ?? undefined} />
              </SelectTrigger>
              <SelectContent>
                {(item.sizeOptions ?? []).map((size) => (
                  <SelectItem
                    key={size.variantId}
                    value={String(size.variantId)}
                  >
                    {size.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span className="truncate pl-2.5 text-xs leading-5">
              {item.size}
            </span>
          )}
          <span className="flex items-start justify-end gap-1">
            <span className="text-sm font-medium tabular-nums">
              {formatPrice(item.price)}
            </span>
            <button
              type="button"
              aria-label={`Remove ${item.productName} from saved items`}
              className="-mr-1 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
              onClick={() => removeItem.mutate({ id: item.id })}
              disabled={removeItem.isPending}
            >
              <X className="size-4" />
            </button>
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {item.productCode ? (
              <span className="tabular-nums">{item.productCode}</span>
            ) : null}
            {item.saleMode && item.canExchange ? (
              <Select
                value={item.saleMode}
                onValueChange={(value) =>
                  changeSaleMode(value as "new" | "exchange")
                }
                disabled={updateItem.isPending}
              >
                <SelectTrigger
                  size="sm"
                  className="text-xs text-foreground"
                  aria-label={`New or Exchange for ${item.productName}`}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="exchange">Exchange</SelectItem>
                </SelectContent>
              </Select>
            ) : item.saleMode ? (
              <span>{item.saleMode === "exchange" ? "Exchange" : "New"}</span>
            ) : null}
            {item.saleMode === "exchange" ? (
              <span className="whitespace-nowrap">Return {quantity} empty</span>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center rounded-md border">
            <button
              type="button"
              aria-label={`One less ${item.productName}`}
              className="p-1.5 hover:bg-muted disabled:opacity-50"
              onClick={() => changeQuantity(quantity - step)}
              disabled={quantity <= min || updateItem.isPending}
            >
              <Minus className="size-3.5" />
            </button>
            <span
              className="min-w-7 text-center text-sm font-medium tabular-nums"
              aria-live="polite"
            >
              {quantity}
            </span>
            <button
              type="button"
              aria-label={`One more ${item.productName}`}
              className="p-1.5 hover:bg-muted disabled:opacity-50"
              onClick={() => changeQuantity(quantity + step)}
              disabled={quantity >= max || updateItem.isPending}
            >
              <Plus className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function FollowedStoresList() {
  const { data, isLoading, isError } = useFollowedStores();

  if (isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton key={index} className="h-56 w-full" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <p className="py-12 text-center text-red-600">
        Failed to load followed stores
      </p>
    );
  }

  const stores = data?.stores ?? [];
  if (stores.length === 0) {
    return (
      <EmptyState
        icon={Store}
        title="No followed stores yet"
        body="Follow a store from its page and it will appear here."
        href="/stores"
        action="Browse stores"
      />
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {stores.map((store) => (
        <FollowedStoreCard key={store.shopId} store={store} />
      ))}
    </div>
  );
}

type FollowedStore = NonNullable<
  ReturnType<typeof useFollowedStores>["data"]
>["stores"][number];

function FollowedStoreCard({ store }: { store: FollowedStore }) {
  const unfollow = useSetShopFollow();
  const href = store.slug
    ? `/stores/${encodeURIComponent(store.slug)}`
    : "/stores";

  return (
    <article className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
      <div className="relative aspect-[16/9] bg-zinc-100">
        {store.image ? (
          <Image
            src={store.image}
            alt=""
            fill
            className="object-contain p-4"
            sizes="(min-width: 1280px) 20rem, (min-width: 640px) 50vw, 100vw"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-zinc-400">
            <Store className="h-10 w-10" />
          </div>
        )}
      </div>
      <div className="space-y-2 p-4">
        <p className="text-sm text-zinc-500">
          Store ID{" "}
          <span className="font-mono text-zinc-800">
            #{store.storeId ?? store.shopId}
          </span>
        </p>
        <h2 className="font-semibold text-zinc-950">{store.name}</h2>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-zinc-600">
            Followers:{store.followerCount.toLocaleString("en-BD")}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                unfollow.mutate({ shopId: store.shopId, follow: false })
              }
              disabled={unfollow.isPending}
            >
              Unfollow
            </Button>
            <Button asChild size="sm">
              <Link href={href}>View</Link>
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function EmptyState({
  icon: Icon,
  title,
  body,
  href,
  action,
}: {
  icon: typeof Heart;
  title: string;
  body: string;
  href: string;
  action: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-6 py-12 text-center">
      <Icon className="mx-auto h-8 w-8 text-zinc-400" />
      <h2 className="mt-3 font-semibold text-zinc-950">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-zinc-600">{body}</p>
      <Button asChild className="mt-4">
        <Link href={href}>{action}</Link>
      </Button>
    </div>
  );
}
