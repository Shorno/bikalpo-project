"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MapPin, Search, Tag } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
} from "@/components/ui/carousel";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounce } from "@/hooks/use-debounce";
import { cn } from "@/lib/utils";
import { getWarehouseStorefrontUrl } from "@/lib/warehouse-storefront-url";
import { orpc } from "@/utils/orpc";

const ALL = "all";
type Sort = "recent" | "oldest" | "name";
const SORTS: { value: Sort; label: string }[] = [
  { value: "recent", label: "Recently Followed" },
  { value: "oldest", label: "Oldest Followed" },
  { value: "name", label: "Name (A–Z)" },
];

/**
 * Following page for the retailer and wholesaler panels, laid out from the
 * client's design (2026-12-12): search, Type (business category) and Sort,
 * then two cards per row. Each card slides through the wholesaler's photos
 * and opens its store.
 *
 * The design's admin-controlled banner slider at the top is left out until
 * the admin banner feature exists (user's call 2026-12-12).
 */
export function FollowingView() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(ALL);
  const [sort, setSort] = useState<Sort>("recent");
  const debouncedSearch = useDebounce(search, 300);

  const following = useQuery({
    ...orpc.warehouseFollow.following.queryOptions({
      input: {
        search: debouncedSearch.trim() || undefined,
        category: category === ALL ? undefined : category,
        sort,
      },
    }),
    placeholderData: keepPreviousData,
  });
  const items = following.data?.items ?? [];
  const categories = following.data?.categories ?? [];
  const followsAnyone = (following.data?.total ?? 0) > 0;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <h1 className="text-base font-semibold sm:text-lg">Following</h1>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search followed stores..."
          aria-label="Search followed stores"
          className="h-10 pl-9"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Type">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {categories.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(value) => setSort(value as Sort)}>
          <SelectTrigger
            className="w-full min-w-0 sm:w-auto sm:min-w-48 [&_[data-slot=select-value]]:truncate"
            aria-label="Sort"
          >
            <span className="text-muted-foreground max-sm:hidden">Sort:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {following.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="aspect-[4/3] rounded-lg" />
          ))}
        </div>
      ) : following.isError ? (
        <Notice title="Couldn't load the stores you follow." />
      ) : !followsAnyone ? (
        <Notice
          title="You aren't following any store yet"
          body="Open a wholesaler's store and press Follow to see it here."
        />
      ) : items.length === 0 ? (
        <Notice title="No followed store matches this search." />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {items.map((item) => (
            <FollowingCard key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Notice({ title, body }: { title: string; body?: string }) {
  return (
    <div className="rounded-lg border px-4 py-12 text-center">
      <p className="text-sm font-medium">{title}</p>
      {body ? (
        <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      ) : null}
    </div>
  );
}

type FollowingItem = {
  id: string;
  name: string;
  slug: string | null;
  location: string | null;
  category: string | null;
  images: string[];
};

/** Seconds between slides (client design: auto slide). */
const SLIDE_EVERY_MS = 4000;

function FollowingCard({ item }: { item: FollowingItem }) {
  const storeUrl = item.slug ? getWarehouseStorefrontUrl(item.slug) : null;

  return (
    <li className="overflow-hidden rounded-lg border bg-card transition-colors hover:border-foreground/25">
      <StoreSlider name={item.name} images={item.images} href={storeUrl} />
      <div className="relative space-y-1 p-4">
        {storeUrl ? (
          // Stretched over the text block; the photos link on their own so
          // the slider stays swipeable.
          <a
            href={storeUrl}
            className="block truncate font-semibold after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-b-lg focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
          >
            {item.name}
          </a>
        ) : (
          <p className="truncate font-semibold">{item.name}</p>
        )}
        {item.location ? (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{item.location}</span>
          </p>
        ) : null}
        {item.category ? (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Tag className="size-3.5 shrink-0" />
            <span className="truncate">{item.category}</span>
          </p>
        ) : null}
      </div>
    </li>
  );
}

function StoreSlider({
  name,
  images,
  href,
}: {
  name: string;
  images: string[];
  href: string | null;
}) {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setCurrent(api.selectedScrollSnap());
    onSelect();
    api.on("select", onSelect);
    return () => {
      api.off("select", onSelect);
    };
  }, [api]);

  // Auto slide, paused while the pointer is on the card's slider or the
  // visitor prefers reduced motion.
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!api || paused || images.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => api.scrollNext(), SLIDE_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [api, paused, images.length]);

  if (images.length === 0) {
    return (
      <div className="flex aspect-[16/9] items-center justify-center bg-muted text-4xl font-semibold text-muted-foreground">
        {name.trim().charAt(0).toUpperCase() || "W"}
      </div>
    );
  }

  return (
    <div
      className="relative bg-muted"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      <Carousel setApi={setApi} opts={{ loop: images.length > 1 }}>
        <CarouselContent className="ml-0">
          {images.map((src, index) => (
            <CarouselItem key={src} className="pl-0">
              {/* Embla swallows the click that ends a swipe, so a tap
                  opens the store and a swipe only slides. */}
              <a
                href={href ?? undefined}
                tabIndex={-1}
                aria-label={`Open ${name}`}
                className="block"
              >
                <img
                  src={src}
                  alt={index === 0 ? name : ""}
                  loading="lazy"
                  draggable={false}
                  className="aspect-[16/9] w-full bg-white object-contain p-2"
                />
              </a>
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>
      {images.length > 1 ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
          {images.map((src, index) => (
            <span
              key={src}
              className={cn(
                "size-1.5 rounded-full bg-white/60 shadow-sm transition-colors",
                index === current && "bg-white",
              )}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
