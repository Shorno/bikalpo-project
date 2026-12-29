import type { Metadata } from "next";
import { Suspense } from "react";
import { CatalogProductsGridSkeleton } from "@/components/features/products/catalog-product-grid";
import { ProductSearch } from "@/components/features/products/product-search";
import { PublicProductsFilter } from "@/components/features/products/public-products-filter";
import { PublicProductsGrid } from "@/components/features/products/public-products-grid";
import { CustomerPreviewBanner } from "@/components/storefront/customer-preview-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { isCustomerStorefrontPreview } from "@/lib/customer-storefront-preview";
import { getActiveCategories } from "@/lib/public-data";

interface ProductsPageProps {
  searchParams: Promise<{
    category?: string;
    subcategory?: string;
    brand?: string;
    sort?: string;
    search?: string;
    page?: string;
    limit?: string;
    preview?: string;
  }>;
}

export const metadata: Metadata = {
  title: "Products",
  description: "Browse active products available through Bikalpo.",
};

export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {
  const params = await searchParams;
  const previewMode = isCustomerStorefrontPreview(params.preview);
  const { preview: _preview, ...catalogParams } = params;

  return (
    <div className="min-h-screen bg-[oklch(0.985_0.004_260)]">
      {previewMode && <CustomerPreviewBanner />}
      <div className="site-container px-4 py-8 sm:px-6 md:py-12 lg:px-8">
        <header className="border-b border-border pb-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center md:gap-6">
            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-foreground md:text-4xl">
              Products
            </h1>

            <div className="w-full md:max-w-xl">
              <Suspense
                fallback={<Skeleton className="h-10 w-full rounded-md" />}
              >
                <CatalogSearch />
              </Suspense>
            </div>
          </div>
        </header>

        <div className="mt-8 flex flex-col gap-7 lg:flex-row lg:gap-8">
          <aside className="hidden w-full shrink-0 lg:block lg:w-64">
            <Suspense fallback={<FilterSkeleton />}>
              <PublicProductsFilter categorySlug={params.category} />
            </Suspense>
          </aside>

          <main className="min-w-0 flex-1">
            <Suspense fallback={<CatalogProductsGridSkeleton />}>
              <PublicProductsGrid
                searchParams={catalogParams}
                previewMode={previewMode}
              />
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  );
}

async function CatalogSearch() {
  const categories = await getActiveCategories(600);
  return (
    <ProductSearch
      categories={categories.map(({ slug, name }) => ({ slug, name }))}
    />
  );
}

function FilterSkeleton() {
  return (
    <div className="space-y-4 rounded-md border bg-background p-4">
      <Skeleton className="h-6 w-24" />
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-5/6" />
      </div>
      <Skeleton className="h-px w-full" />
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  );
}
