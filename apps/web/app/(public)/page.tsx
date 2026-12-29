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
import { AutoScrollStrip } from "@/components/ui/auto-scroll-strip";
import { ToLetMarketHero } from "@/components/features/to-let/to-let-market-hero";
import { getPublicOrpcClient } from "@/lib/orpc/public-server";
import {
  getActiveBrands,
  getActiveOffers,
  getCategoriesWithProducts,
  getReferenceProductsWithQuery,
} from "@/lib/public-data";
import { getSession } from "@/utils/auth";
import { client } from "@/utils/orpc";

export const revalidate = 60;

export const metadata: Metadata = {
  title: { absolute: "Bikalpo | Shop Everyday Products" },
  description:
    "Browse recently added products, active categories, brands, and offers on Bikalpo.",
};

const PRODUCTS_PER_CATEGORY = 10;
const PRODUCTS_ON_PHONE = 4;

type HomeCategory = Awaited<ReturnType<typeof getHomeCategories>>[number];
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

/** What the buyer orders most comes first, then the admin's own order. */
async function getHomeCategories() {
  const [categories, mine] = await Promise.all([
    getCategoriesWithProducts(1, 60),
    getMyCategorySlugs(),
  ]);
  const place = (slug: string) => {
    const index = mine.indexOf(slug);
    return index === -1 ? mine.length : index;
  };
  const sorted = [...categories].sort((a, b) => place(a.slug) - place(b.slug));

  return Promise.all(
    sorted.map(async (category) => {
      const { products } = await getReferenceProductsWithQuery(
        {
          category: category.slug,
          page: "1",
          limit: String(PRODUCTS_PER_CATEGORY),
          sort: "newest",
        },
        60,
      );
      return { ...category, products };
    }),
  );
}

async function getMyCategorySlugs() {
  if (!(await getSession())) return [];
  try {
    return (await client.customer.getMyCategories()).slugs;
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const [slides, categories, brands, offers] = await Promise.all([
    getHomeSlides(),
    getHomeCategories(),
    getActiveBrands(60),
    getActiveOffers(4, 60),
  ]);

  return (
    <div className="min-h-screen bg-[oklch(0.985_0.004_260)] text-foreground">
      <main>
        <div className="border-b border-border/70 bg-background">
          <ToLetMarketHero slides={slides.length ? slides : defaultBanners.home}>
            <HomeProductSearch
              categories={categories.map(({ slug, name }) => ({ slug, name }))}
            />
          </ToLetMarketHero>
          {categories.length > 0 ? (
            <CategoryStrip categories={categories} />
          ) : (
            <div className="h-8" />
          )}
        </div>

        {offers.length > 0 ? <ActiveOffers offers={offers} /> : null}

        <div className="site-container space-y-8 px-4 py-8 sm:space-y-12 sm:px-6 sm:py-12 lg:px-8">
          {categories.length > 0 ? (
            categories.map((category) => (
              <CategoryProducts key={category.id} category={category} />
            ))
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background px-6 text-center">
              <Package className="mb-4 size-9 text-muted-foreground/70" />
              <h2 className="text-lg font-semibold">Products coming soon</h2>
            </div>
          )}
        </div>

        {brands.length > 0 ? <BrandDirectory brands={brands} /> : null}
      </main>
    </div>
  );
}

/** Two rows of a category: 2 x 5 on a computer, 2 x 2 on a phone. */
function CategoryProducts({ category }: { category: HomeCategory }) {
  const headingId = `category-${category.id}`;
  return (
    <section aria-labelledby={headingId}>
      <SectionHeading
        id={headingId}
        title={category.name}
        href={`/products?category=${category.slug}`}
        linkLabel="See All"
      />
      <CatalogProductGrid>
        {category.products.map((product, index) => (
          <div
            key={product.id}
            className={
              index < PRODUCTS_ON_PHONE ? "grid" : "hidden min-[801px]:grid"
            }
          >
            <ConsumerProductCard product={product} />
          </div>
        ))}
      </CatalogProductGrid>
    </section>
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
        <AutoScrollStrip className="-mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
          {categories.map((category) => (
            <li key={category.id} className="w-24 shrink-0">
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
        </AutoScrollStrip>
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
  id,
  title,
  href,
  linkLabel,
}: {
  id?: string;
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-4 sm:mb-5">
      <h2
        id={id}
        className="min-w-0 text-lg font-semibold tracking-tight text-foreground sm:text-2xl"
      >
        {title}
      </h2>
      {href && linkLabel ? (
        <Link
          href={href}
          aria-label={`${linkLabel}: ${title}`}
          className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline hover:underline-offset-4"
        >
          {linkLabel}
          <ArrowRight className="size-4" />
        </Link>
      ) : null}
    </div>
  );
}
