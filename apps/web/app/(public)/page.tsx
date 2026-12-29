import { defaultBanners } from "@bikalpo-project/api/lib/tolet-banner";
import {
  ArrowRight,
  Building2,
  Package,
  ShoppingBag,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { HomeProductSearch } from "@/components/features/landing/home-product-search";
import { CatalogProductGrid } from "@/components/features/products/catalog-product-grid";
import { ConsumerProductCard } from "@/components/features/products/consumer-product-card";
import { ToLetMarketHero } from "@/components/features/to-let/to-let-market-hero";
import { getPublicOrpcClient } from "@/lib/orpc/public-server";
import {
  getActiveBrands,
  getActiveOffers,
  getCategoriesWithProducts,
  getReferenceProductsWithQuery,
} from "@/lib/public-data";

export const revalidate = 60;

export const metadata: Metadata = {
  title: { absolute: "Bikalpo | Shop Everyday Products" },
  description:
    "Browse recently added products, active categories, brands, and offers on Bikalpo.",
};

type HomeCategory = Awaited<
  ReturnType<typeof getCategoriesWithProducts>
>[number];
type HomeBrand = Awaited<ReturnType<typeof getActiveBrands>>[number];
type HomeOffer = Awaited<ReturnType<typeof getActiveOffers>>[number];

/** The page still shows, with its own picture, if the banner cannot be read. */
async function getHomeSlides() {
  try {
    const banner = await getPublicOrpcClient(60).toLetBanner.getPublic({
      page: "home",
    });
    return banner.slides;
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const [slides, categoryRows, productResult, brands, offers] = await Promise.all([
    getHomeSlides(),
    getCategoriesWithProducts(1, 60),
    getReferenceProductsWithQuery(
      { page: "1", limit: "12", sort: "newest" },
      60,
    ),
    getActiveBrands(60),
    getActiveOffers(4, 60),
  ]);

  const products = Array.from(
    new Map(
      productResult.products.map((product) => [product.id, product]),
    ).values(),
  );

  return (
    <div className="min-h-screen bg-[oklch(0.985_0.004_260)] text-foreground">
      <main>
        <div className="border-b border-border/70 bg-background">
          <ToLetMarketHero slides={slides.length ? slides : defaultBanners.home}>
            <HomeProductSearch
              categories={categoryRows.map(({ slug, name }) => ({
                slug,
                name,
              }))}
            />
          </ToLetMarketHero>
          {categoryRows.length > 0 ? (
            <CategoryStrip categories={categoryRows} />
          ) : (
            <div className="h-8" />
          )}
        </div>
        {offers.length > 0 ? <ActiveOffers offers={offers} /> : null}

        <section className="border-b border-border/70 bg-background py-12 sm:py-16">
          <div className="site-container px-4 sm:px-6 lg:px-8">
            <SectionHeading
              title="Recently added"
              href="/products"
              linkLabel="View all products"
            />

            {products.length > 0 ? (
              <CatalogProductGrid>
                {products.map((product) => (
                  <ConsumerProductCard key={product.id} product={product} />
                ))}
              </CatalogProductGrid>
            ) : (
              <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/25 px-6 text-center">
                <Package className="mb-4 size-9 text-muted-foreground/70" />
                <h2 className="text-lg font-semibold">Catalog coming soon</h2>
                <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                  There are no public products available right now. Please check
                  again after new products are published.
                </p>
              </div>
            )}
          </div>
        </section>

        {brands.length > 0 ? <BrandDirectory brands={brands} /> : null}
      </main>
    </div>
  );
}

function CategoryStrip({ categories }: { categories: HomeCategory[] }) {
  return (
    <section className="site-container px-4 pt-6 pb-5 sm:px-6 sm:pt-8 sm:pb-7 lg:px-8">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="text-base font-semibold text-foreground">
          Shop by category
        </h2>
        <Link
          href="/products"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
        >
          All products
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <nav aria-label="Product categories">
        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
          {categories.map((category) => (
            <li key={category.id} className="w-24 shrink-0 snap-start">
              <Link
                href={`/products?category=${category.slug}`}
                className="group flex flex-col items-center gap-2 rounded-lg border border-border bg-background p-2.5 text-center transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <CategoryImage category={category} />
                <span className="line-clamp-2 text-xs font-medium leading-4 text-foreground">
                  {category.name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}

function CategoryImage({ category }: { category: HomeCategory }) {
  return (
    <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-[oklch(0.965_0.008_250)]">
      {category.image ? (
        <Image
          src={category.image}
          alt=""
          fill
          className="object-contain p-1.5"
          sizes="56px"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-muted-foreground">
          {category.name.charAt(0)}
        </div>
      )}
    </div>
  );
}

function ActiveOffers({ offers }: { offers: HomeOffer[] }) {
  return (
    <section className="border-b border-border/70 bg-[oklch(0.972_0.008_250)] py-12 sm:py-16">
      <div className="site-container px-4 sm:px-6 lg:px-8">
        <SectionHeading
          title="Current offers"
          href="/offers"
          linkLabel="View all offers"
        />

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {offers.map((offer) => {
            const image = offer.bannerImage || offer.imageUrl;
            return (
              <Link
                key={offer.id}
                href={`/offers/${offer.id}`}
                className="group overflow-hidden rounded-xl border border-border bg-background shadow-sm transition-[border-color,box-shadow] duration-200 ease-out hover:border-primary/35 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <div className="relative aspect-[16/9] border-b border-border bg-muted">
                  {image ? (
                    <Image
                      src={image}
                      alt={offer.title}
                      fill
                      className="object-cover"
                      sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 25vw"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-[oklch(0.94_0.02_250)]">
                      <ShoppingBag className="size-8 text-muted-foreground" />
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="line-clamp-2 text-sm font-semibold leading-5">
                      {offer.title}
                    </h3>
                    {offer.discountPercentage > 0 ? (
                      <span className="shrink-0 rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold tabular-nums text-primary">
                        {offer.discountPercentage}% off
                      </span>
                    ) : null}
                  </div>
                  {offer.description ? (
                    <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">
                      {offer.description}
                    </p>
                  ) : null}
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                    View offer
                    <ArrowRight className="size-3" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function BrandDirectory({ brands }: { brands: HomeBrand[] }) {
  return (
    <section className="bg-[oklch(0.985_0.004_260)] py-12 sm:py-16">
      <div className="site-container px-4 sm:px-6 lg:px-8">
        <SectionHeading title="Browse brands" />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {brands.map((brand) => (
            <Link
              key={brand.id}
              href={`/products?brand=${brand.slug}`}
              className="group flex min-h-28 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-5 text-center transition-[border-color,box-shadow] duration-200 ease-out hover:border-primary/35 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="relative h-10 w-24">
                {brand.logo ? (
                  <Image
                    src={brand.logo}
                    alt=""
                    fill
                    className="object-contain"
                    sizes="96px"
                  />
                ) : (
                  <Building2 className="mx-auto size-8 text-muted-foreground" />
                )}
              </div>
              <span className="line-clamp-1 text-xs font-medium text-foreground">
                {brand.name}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function SectionHeading({
  title,
  href,
  linkLabel,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4 sm:mb-8">
      <h2 className="text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-3xl">
        {title}
      </h2>
      {href && linkLabel ? (
        <Link
          href={href}
          className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline hover:underline-offset-4 sm:inline-flex"
        >
          {linkLabel}
          <ArrowRight className="size-4" />
        </Link>
      ) : null}
    </div>
  );
}
