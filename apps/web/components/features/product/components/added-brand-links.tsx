import { ChevronRight } from "lucide-react";
import Link from "next/link";

export type AddedBrand = { id: number; name: string; href: string };

/** The added brands a search finds. */
export function findAddedBrands(brands: AddedBrand[], search: string) {
  return brands
    .filter((brand) =>
      brand.name.toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort((left, right) => left.name.localeCompare(right.name));
}

/**
 * Brands this product already has, at the end of the brand picker. The same
 * name and brand is one product, so these open it to add a size instead of
 * adding the brand twice (user 2026-12-29).
 */
export function AddedBrandLinks({
  brands,
  search,
}: {
  brands: AddedBrand[];
  search: string;
}) {
  const matches = findAddedBrands(brands, search);
  if (matches.length === 0) return null;

  return (
    <div className="border-t pt-2 first:border-t-0 first:pt-0">
      <p className="px-3 pb-1 text-xs text-muted-foreground">
        Already added. Open one to add a size.
      </p>
      {matches.map((brand) => (
        <Link
          key={brand.id}
          href={brand.href}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-muted/80"
        >
          <span className="min-w-0 flex-1 truncate font-medium">
            {brand.name}
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      ))}
    </div>
  );
}
