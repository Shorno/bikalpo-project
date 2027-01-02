"use client";

import {
  Clock3,
  Filter,
  Flag,
  Heart,
  MapPin,
  Package,
  Phone,
  RotateCcw,
  ShoppingBag,
  Star,
  X,
} from "lucide-react";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { formatStoreTime } from "@/lib/store-hours";
import { cn } from "@/lib/utils";
import { StoreReportDialog } from "./store-report-dialog";

export type {
  StorefrontAddSelection,
  StorefrontProduct,
} from "./storefront-product-card";
export { StorefrontProductCard } from "./storefront-product-card";

export interface StorefrontFacet {
  name: string;
  slug: string;
  count: number;
  subcategories: Array<{ name: string; slug: string; count: number }>;
}

interface StoreHeaderProps {
  shop: {
    id: string;
    name: string;
    shopName: string | null;
    shopSlug: string | null;
    sellerId: string | null;
    shopLogo: string | null;
    shopAddress: string | null;
    shopOpeningTime: string | null;
    shopClosingTime: string | null;
    phoneNumber: string | null;
  };
  stats: {
    averageRating: number;
    totalReviews: number;
    totalOrders: number;
  };
  followerCount: number;
  isFollowing: boolean;
  isFollowPending: boolean;
  onToggleFollow: () => void;
}

export function StoreHeader({
  shop,
  stats,
  followerCount,
  isFollowing,
  isFollowPending,
  onToggleFollow,
}: StoreHeaderProps) {
  const displayName = shop.shopName || shop.name;
  // Rating, orders and followers only — the store's public scorecard.
  const metrics = [
    {
      icon: Star,
      value: stats.totalReviews > 0 ? stats.averageRating.toFixed(1) : "—",
      label:
        stats.totalReviews > 0
          ? `${stats.totalReviews.toLocaleString("en-BD")} ${stats.totalReviews === 1 ? "review" : "reviews"}`
          : "No reviews",
    },
    {
      icon: ShoppingBag,
      value: stats.totalOrders.toLocaleString("en-BD"),
      label: stats.totalOrders === 1 ? "order" : "orders",
    },
    {
      icon: Heart,
      value: followerCount.toLocaleString("en-BD"),
      label: followerCount === 1 ? "follower" : "followers",
    },
  ];
  const actionClass = "h-10 max-lg:flex-1 max-lg:px-2 max-sm:text-xs";

  return (
    <header id="store-information" className="scroll-mt-28 border-b bg-white">
      {/* Desktop: details | actions, metrics beneath. Mobile: details, metrics, then actions. */}
      <div className="site-container grid gap-y-4 px-3 py-6 sm:px-6 md:py-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-x-6 lg:gap-y-6 lg:px-8">
        <div className="flex min-w-0 items-start justify-between gap-4 lg:col-start-1 lg:row-start-1">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-3">
              {shop.shopLogo && (
                <Image
                  src={shop.shopLogo}
                  alt=""
                  width={48}
                  height={48}
                  className="size-12 shrink-0 rounded-lg border bg-white object-cover"
                />
              )}
              <h1 className="truncate text-2xl font-bold tracking-tight text-slate-950 md:text-3xl">
                {displayName}
              </h1>
            </div>
            {shop.shopAddress && (
              <p className="mt-2 flex max-w-3xl items-start gap-1.5 text-sm leading-5 text-slate-600">
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
                <span>{shop.shopAddress}</span>
              </p>
            )}
            {shop.shopOpeningTime && shop.shopClosingTime && (
              <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
                <Clock3
                  className="size-4 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
                <span>
                  Open {formatStoreTime(shop.shopOpeningTime)}–
                  {formatStoreTime(shop.shopClosingTime)}
                </span>
              </p>
            )}
            {shop.sellerId ? (
              <p className="mt-2 text-sm text-slate-600">
                Seller ID{" "}
                <span className="font-medium break-words text-slate-950">
                  {shop.sellerId}
                </span>
              </p>
            ) : null}
          </div>
          {shop.shopSlug ? <StoreQrCode slug={shop.shopSlug} /> : null}
        </div>

        <div className="order-3 flex items-center gap-2 lg:order-none lg:col-start-2 lg:row-start-1 lg:flex-wrap lg:justify-end">
          <Button
            type="button"
            variant={isFollowing ? "outline" : "default"}
            className={cn(actionClass, isFollowing && "bg-white")}
            aria-pressed={isFollowing}
            disabled={isFollowPending}
            onClick={onToggleFollow}
          >
            <Heart
              className={cn("size-4", isFollowing && "fill-current")}
              aria-hidden="true"
            />
            {isFollowPending
              ? "Updating…"
              : isFollowing
                ? "Following"
                : "Follow"}
          </Button>
          {shop.phoneNumber && (
            <Button
              asChild
              variant="outline"
              className={cn(actionClass, "bg-white")}
            >
              <a href={`tel:${shop.phoneNumber}`}>
                <Phone className="size-4" aria-hidden="true" />
                Contact store
              </a>
            </Button>
          )}
          <StoreReportDialog
            shopId={shop.id}
            name={displayName}
            trigger={
              <Button
                type="button"
                variant="outline"
                className={cn(actionClass, "bg-white")}
              >
                <Flag className="size-4" aria-hidden="true" />
                Report issue
              </Button>
            }
          />
        </div>

        <div className="order-2 grid grid-cols-3 border-y lg:order-none lg:col-span-2 lg:row-start-2 lg:flex lg:flex-wrap">
          {metrics.map(({ icon: Icon, value, label }) => (
            <div
              key={label}
              className="flex min-h-16 min-w-0 items-center gap-3 border-r px-3 first:pl-0 last:border-r-0 max-sm:gap-2 max-sm:px-2 lg:min-w-40 lg:px-5"
            >
              <Icon
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold tabular-nums text-slate-950">
                  {value}
                </p>
                <p className="truncate text-xs text-slate-500">{label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </header>
  );
}

/**
 * The store's link. The scanner at checkout picks this seller from it; any
 * phone camera opens the store.
 */
function StoreQrCode({ slug }: { slug: string }) {
  if (typeof window === "undefined") return null;
  return (
    <div className="shrink-0 rounded-lg border bg-white p-2">
      <QRCodeSVG
        value={`${window.location.origin}/stores/${encodeURIComponent(slug)}`}
        title="Seller QR code"
        className="size-20 sm:size-24"
        level="M"
      />
    </div>
  );
}

interface CategoryFilterProps {
  facets: StorefrontFacet[];
  category: string;
  subcategory: string;
  onCategoryChange: (value: string) => void;
  onSubcategoryChange: (value: string) => void;
}

function CategoryFilter({
  facets,
  category,
  subcategory,
  onCategoryChange,
  onSubcategoryChange,
}: CategoryFilterProps) {
  const selectedCategory = facets.find((facet) => facet.slug === category);

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
          Category
        </p>
        <div className="space-y-1">
          <FilterOption
            active={!category}
            count={facets.reduce((sum, facet) => sum + facet.count, 0)}
            label="All products"
            onClick={() => onCategoryChange("")}
          />
          {facets.map((facet) => (
            <FilterOption
              key={facet.slug}
              active={category === facet.slug}
              count={facet.count}
              label={facet.name}
              onClick={() => onCategoryChange(facet.slug)}
            />
          ))}
        </div>
      </div>

      {selectedCategory && selectedCategory.subcategories.length > 0 && (
        <div className="border-t pt-4">
          <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
            {selectedCategory.name} subcategories
          </p>
          <div className="space-y-1">
            <FilterOption
              active={!subcategory}
              count={selectedCategory.count}
              label="All subcategories"
              onClick={() => onSubcategoryChange("")}
            />
            {selectedCategory.subcategories.map((facet) => (
              <FilterOption
                key={facet.slug}
                active={subcategory === facet.slug}
                count={facet.count}
                label={facet.name}
                onClick={() => onSubcategoryChange(facet.slug)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FilterOption({
  active,
  count,
  label,
  onClick,
}: {
  active: boolean;
  count: number;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        active
          ? "bg-blue-50 font-medium text-primary"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
      )}
    >
      <span className="truncate">{label}</span>
      <span
        className={cn(
          "shrink-0 font-mono text-[11px] tabular-nums",
          active ? "text-primary" : "text-slate-400",
        )}
      >
        {count}
      </span>
    </button>
  );
}

export function StorefrontCategorySidebar(props: CategoryFilterProps) {
  const hasFilters = !!(props.category || props.subcategory);

  return (
    <aside className="sticky top-24 hidden self-start rounded-lg border bg-slate-50/60 lg:block">
      <div className="flex min-h-12 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Filter className="size-4 text-primary" aria-hidden="true" />
          Browse catalog
        </div>
        {hasFilters && (
          <button
            type="button"
            onClick={() => props.onCategoryChange("")}
            className="text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            Reset
          </button>
        )}
      </div>
      <div className="p-2.5">
        <CategoryFilter {...props} />
      </div>
    </aside>
  );
}

interface MobileFiltersProps {
  facets: StorefrontFacet[];
  category: string;
  subcategory: string;
  activeCount: number;
  onApply: (category: string, subcategory: string) => void;
}

export function StorefrontMobileFilters({
  facets,
  category,
  subcategory,
  activeCount,
  onApply,
}: MobileFiltersProps) {
  const [open, setOpen] = useState(false);
  const [draftCategory, setDraftCategory] = useState(category);
  const [draftSubcategory, setDraftSubcategory] = useState(subcategory);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraftCategory(category);
      setDraftSubcategory(subcategory);
    }
    setOpen(nextOpen);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        <Button variant="outline" className="h-11 lg:hidden">
          <Filter className="size-4" aria-hidden="true" />
          Filters
          {activeCount > 0 && (
            <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
              {activeCount}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="w-[88%] gap-0 bg-white p-0 shadow-none sm:max-w-sm"
      >
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle>Filter products</SheetTitle>
          <SheetDescription>
            Choose a category and subcategory, then apply your selection.
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">
          <CategoryFilter
            facets={facets}
            category={draftCategory}
            subcategory={draftSubcategory}
            onCategoryChange={(value) => {
              setDraftCategory(value);
              setDraftSubcategory("");
            }}
            onSubcategoryChange={setDraftSubcategory}
          />
        </div>
        <SheetFooter className="grid grid-cols-2 border-t bg-slate-50 p-4">
          <Button
            type="button"
            variant="outline"
            className="h-11 bg-white"
            onClick={() => {
              setDraftCategory("");
              setDraftSubcategory("");
            }}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Reset
          </Button>
          <Button
            type="button"
            className="h-11"
            onClick={() => {
              onApply(draftCategory, draftSubcategory);
              setOpen(false);
            }}
          >
            Apply filters
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function ActiveFilterSummary({
  query,
  categoryLabel,
  subcategoryLabel,
  onClear,
}: {
  query: string;
  categoryLabel?: string;
  subcategoryLabel?: string;
  onClear: () => void;
}) {
  const values = [
    query ? `Search: ${query}` : "",
    categoryLabel ? `Category: ${categoryLabel}` : "",
    subcategoryLabel ? `Subcategory: ${subcategoryLabel}` : "",
  ].filter(Boolean);

  if (values.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 border-t px-4 py-2.5">
      <span className="text-xs font-medium text-slate-500">Active:</span>
      {values.map((value) => (
        <span
          key={value}
          className="max-w-full truncate rounded-md border bg-slate-50 px-2 py-1 text-xs text-slate-700"
        >
          {value}
        </span>
      ))}
      <button
        type="button"
        onClick={onClear}
        className="inline-flex min-h-8 items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <X className="size-3.5" aria-hidden="true" />
        Clear all
      </button>
    </div>
  );
}

export function StorefrontEmptyState({
  filtered,
  onClear,
}: {
  filtered: boolean;
  onClear: () => void;
}) {
  return (
    <div className="rounded-lg border border-dashed bg-slate-50/60 px-6 py-16 text-center">
      <Package className="mx-auto size-10 text-slate-300" aria-hidden="true" />
      <h2 className="mt-4 text-base font-semibold text-slate-950">
        {filtered ? "No matching products" : "This store has no products yet"}
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500">
        {filtered
          ? "Try a different search or clear the current category filters."
          : "The retailer has not published any in-stock products for customers."}
      </p>
      {filtered && (
        <Button
          type="button"
          variant="outline"
          className="mt-5 h-11 bg-white"
          onClick={onClear}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Clear filters
        </Button>
      )}
    </div>
  );
}

export function StorefrontSkeleton() {
  return (
    <div className="min-h-screen">
      <div className="border-b bg-slate-50/70">
        <div className="site-container px-3 py-6 sm:px-6 lg:px-8">
          <Skeleton className="mb-5 h-3 w-48" />
          <div className="flex items-center gap-4">
            <Skeleton className="size-16 rounded-lg" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-4 w-80 max-w-[70vw]" />
            </div>
          </div>
        </div>
      </div>
      <div className="site-container px-3 py-7 sm:px-6 lg:px-8">
        <div className="mb-6 rounded-lg border p-4">
          <div className="flex gap-3">
            <Skeleton className="h-11 flex-1" />
            <Skeleton className="h-11 w-40" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 min-[560px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-lg border bg-white"
            >
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-3 p-4">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-7 w-28" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-11 w-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
