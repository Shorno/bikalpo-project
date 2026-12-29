import type { Metadata } from "next";
import { SellersView } from "@/components/features/sellers/sellers-view";
import { CustomerPreviewBanner } from "@/components/storefront/customer-preview-banner";
import { isCustomerStorefrontPreview } from "@/lib/customer-storefront-preview";
import { getPublicOrpcClient } from "@/lib/orpc/public-server";
import { getActiveCategories } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Sellers",
  description: "Find shops near you by place and by what they sell.",
};

export default async function StoresPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const previewMode = isCustomerStorefrontPreview((await searchParams).preview);
  // The shops still show if the banner or the categories cannot be read.
  const [banner, categories] = await Promise.allSettled([
    getPublicOrpcClient(60).toLetBanner.getPublic({ page: "sellers" }),
    getActiveCategories(600),
  ]);

  return (
    <>
      {previewMode && <CustomerPreviewBanner />}
      <SellersView
        slides={banner.status === "fulfilled" ? banner.value.slides : []}
        categories={
          categories.status === "fulfilled"
            ? categories.value.map(({ slug, name }) => ({ slug, name }))
            : []
        }
        previewMode={previewMode}
      />
    </>
  );
}
