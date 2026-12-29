"use client";

import {
  defaultBanners,
  type ToLetBannerSlide,
} from "@bikalpo-project/api/lib/tolet-banner";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Loader2, Locate, MapPin, Search } from "lucide-react";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { SellerCard } from "@/components/features/landing/seller-card";
import { ProductPagination } from "@/components/features/products/product-pagination";
import { ToLetMarketHero } from "@/components/features/to-let/to-let-market-hero";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCurrentPositionWithFallback,
  getGeolocationErrorMessage,
  getLocationPermission,
} from "@/lib/browser-geolocation";
import { withCustomerStorefrontPreview } from "@/lib/customer-storefront-preview";
import { orpc } from "@/utils/orpc";

const ALL_CATEGORIES = "all";
const PAGE_SIZE = 12;
const cardGrid =
  "grid grid-cols-2 gap-[9px] min-[801px]:grid-cols-5 min-[801px]:gap-3";

type BuyerPlace =
  | { status: "unknown" | "finding" }
  | { status: "found"; lat: string; lng: string };

interface SellersViewProps {
  slides: ToLetBannerSlide[];
  categories: { slug: string; name: string }[];
  previewMode: boolean;
}

/** The Sellers page: banner and search like To-Let, then the shops. */
export function SellersView({
  slides,
  categories,
  previewMode,
}: SellersViewProps) {
  const [{ location, category, page }, setQuery] = useQueryStates({
    location: parseAsString.withDefault(""),
    category: parseAsString,
    page: parseAsInteger.withDefault(1),
  });
  const locationInput = useRef<HTMLInputElement>(null);
  const { place, findPlace } = useBuyerPlace();

  const { data, isPending, isError, isFetching, refetch } = useQuery(
    orpc.customer.getShops.queryOptions({
      input: {
        location: location || undefined,
        category: category ?? undefined,
        ...(place.status === "found" && { lat: place.lat, lng: place.lng }),
        page,
        limit: PAGE_SIZE,
      },
      staleTime: 1000 * 60 * 2,
      placeholderData: keepPreviousData,
    }),
  );
  const shops = data?.shops ?? [];
  const hasFilters = !!(location || category);

  const typedLocation = () =>
    locationInput.current?.value.trim().slice(0, 100) || null;
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery({ location: typedLocation(), page: null });
  };
  const handleCategoryChange = (value: string) =>
    setQuery({
      category: value === ALL_CATEGORIES ? null : value,
      location: typedLocation(),
      page: null,
    });
  const clearFilters = () => {
    if (locationInput.current) locationInput.current.value = "";
    setQuery({ location: null, category: null, page: null });
  };

  return (
    <div className="min-h-screen bg-muted/30 pb-10">
      <ToLetMarketHero slides={slides.length ? slides : defaultBanners.sellers}>
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-card p-2 shadow-lg sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_auto] sm:p-2.5"
        >
          <div className="relative">
            <MapPin
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              // A link or the Back button can change the place from outside.
              key={location}
              ref={locationInput}
              aria-label="Location or shop name"
              placeholder="Location"
              defaultValue={location}
              maxLength={100}
              className="h-11 bg-background pl-9"
            />
          </div>
          <Select
            value={category ?? ALL_CATEGORIES}
            onValueChange={handleCategoryChange}
          >
            <SelectTrigger
              aria-label="Category"
              className="w-full bg-background data-[size=default]:h-11"
            >
              <SelectValue>
                {categories.find(({ slug }) => slug === category)?.name ??
                  "Category"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_CATEGORIES}>All categories</SelectItem>
              {categories.map(({ slug, name }) => (
                <SelectItem key={slug} value={slug}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="submit"
            className="col-span-2 h-11 sm:col-span-1 sm:px-5"
          >
            {isFetching && !isPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="size-4" aria-hidden="true" />
            )}
            Search
          </Button>
        </form>
      </ToLetMarketHero>

      <section
        aria-label="Shops"
        className="site-container px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8"
      >
        <div className="mb-4 flex min-h-9 items-center justify-between gap-3 text-sm text-muted-foreground">
          <p role="status">
            {data && (
              <>
                <span className="font-semibold tabular-nums text-foreground">
                  {data.pagination.totalCount}
                </span>{" "}
                {data.pagination.totalCount === 1 ? "shop" : "shops"}
              </>
            )}
            {hasFilters && (
              <Button
                variant="link"
                size="sm"
                onClick={clearFilters}
                className="ml-1 px-1"
              >
                Clear
              </Button>
            )}
          </p>
          {place.status === "found" ? (
            <span className="flex items-center gap-1.5">
              <Locate className="size-4" aria-hidden="true" />
              Nearest first
            </span>
          ) : (
            <Button
              variant="outline"
              size="sm"
              disabled={place.status === "finding"}
              onClick={() => findPlace(true)}
            >
              {place.status === "finding" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Locate className="size-4" aria-hidden="true" />
              )}
              Use my location
            </Button>
          )}
        </div>

        {isPending ? (
          <div className={cardGrid}>
            {Array.from({ length: 5 }, (_, i) => (
              <ShopCardSkeleton key={i} />
            ))}
          </div>
        ) : isError ? (
          <div className="py-16 text-center">
            <p className="font-semibold">The shops could not be loaded</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => refetch()}
            >
              Try again
            </Button>
          </div>
        ) : shops.length === 0 ? (
          <div className="py-16 text-center">
            <p className="font-semibold">No shops found</p>
            {hasFilters && (
              <Button
                variant="outline"
                className="mt-4"
                onClick={clearFilters}
              >
                Show all shops
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className={cardGrid}>
              {shops.map((shop) => (
                <SellerCard
                  key={shop.id}
                  seller={{
                    id: shop.id,
                    name: shop.shopName || shop.name,
                    slug: shop.shopSlug,
                    role: "shop_owner",
                    address: shop.shopAddress || "",
                    area: shop.cardProfile?.area,
                    district: shop.cardProfile?.district || "",
                    division: shop.cardProfile?.division || "",
                    nature: shop.cardProfile?.nature || shop.businessType,
                    category: shop.cardProfile?.category,
                    logo: shop.shopLogo,
                    images: shop.cardProfile?.images,
                  }}
                  href={
                    shop.shopSlug
                      ? withCustomerStorefrontPreview(
                          `/stores/${encodeURIComponent(shop.shopSlug)}`,
                          previewMode,
                        )
                      : undefined
                  }
                />
              ))}
            </div>
            <div className="mt-8">
              <ProductPagination pagination={data.pagination} itemName="shops" />
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/** Asks once for the buyer's place, to show the nearest shops first. */
function useBuyerPlace() {
  const [place, setPlace] = useState<BuyerPlace>({ status: "unknown" });
  const asked = useRef(false);

  const findPlace = useCallback(async (askedByBuyer = false) => {
    if (!navigator.geolocation) return;
    setPlace({ status: "finding" });
    try {
      const { coords } = await getCurrentPositionWithFallback(
        navigator.geolocation,
      );
      setPlace({
        status: "found",
        lat: String(coords.latitude),
        lng: String(coords.longitude),
      });
    } catch (error) {
      setPlace({ status: "unknown" });
      if (!askedByBuyer) return;
      const permission = await getLocationPermission();
      toast.error(
        getGeolocationErrorMessage(error, "a place", permission?.state),
      );
    }
  }, []);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    findPlace();
  }, [findPlace]);

  return { place, findPlace };
}

function ShopCardSkeleton() {
  return (
    <div className="min-w-0 overflow-hidden rounded-[10px] border bg-card">
      <Skeleton className="h-[145px] rounded-none min-[801px]:h-[185px]" />
      <div className="space-y-1 p-[7px] min-[801px]:p-[9px]">
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-2.5 w-3/4" />
        <Skeleton className="h-2.5 w-1/3" />
      </div>
    </div>
  );
}
