"use client";

import type { OwnerProductDetail } from "@bikalpo-project/api/routers/helpers/owner-product-detail";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import type { FetchPrintLabels } from "@/components/features/labels/print-labels-dialog";
import { CatalogProductDetail } from "@/components/features/product/catalog-product-detail";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { orpc } from "@/utils/orpc";
import { BackLink } from "@/components/navigation/back-link";

/**
 * A seller's own product, opened from their product list (client, 2026-12):
 * what the Product Catalog shows for it, plus the seller's Product History,
 * Performance, Variant Stock and Pricing. Retailer and wholesaler share it.
 */
export function OwnerProductView({
  productId,
  queryKey,
  fetchDetail,
  listUrl,
  editHref,
  fetchPrintLabels,
}: {
  productId: number;
  queryKey: readonly unknown[];
  fetchDetail: (input: { productId: number }) => Promise<OwnerProductDetail>;
  listUrl: string;
  editHref: (productId: number) => string;
  fetchPrintLabels: FetchPrintLabels;
}) {
  const valid = Number.isInteger(productId) && productId > 0;
  const detailQuery = useQuery({
    queryKey: [...queryKey, { productId }],
    queryFn: () => fetchDetail({ productId }),
    enabled: valid,
    // A missing product will not appear on retry.
    retry: (failureCount, error) =>
      (error as { code?: string }).code !== "NOT_FOUND" && failureCount < 2,
  });
  const detail = detailQuery.data;
  const reviewsQuery = useQuery({
    ...orpc.customer.getProductReviews.queryOptions({
      input: { productId: detail?.product.id ?? 0 },
    }),
    enabled: Boolean(detail?.product.id),
  });

  if (valid && detailQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-[420px] w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="mx-auto max-w-6xl space-y-3 p-6">
        <p className="text-sm text-destructive">
          This product is not in your products.
        </p>
        <Button asChild variant="outline" size="sm">
          <BackLink href={listUrl}>
            <ArrowLeft className="size-4" />
            Back to Products
          </BackLink>
        </Button>
      </div>
    );
  }

  return (
    <CatalogProductDetail
      product={detail.product}
      brandId={detail.brandId}
      reviews={reviewsQuery.data?.reviews ?? []}
      stats={reviewsQuery.data?.stats ?? { averageRating: 0, totalReviews: 0 }}
      listingUrl={listUrl}
      listingLabel="Products"
      viewer="seller"
      owner={detail}
      printLabels={{
        queryKey,
        fetchLabels: fetchPrintLabels,
        productId: detail.ownProductId,
        coreProductId: detail.coreProductId ?? undefined,
      }}
      primaryAction={{
        label: "Edit Product",
        href: editHref(detail.ownProductId),
        kind: "edit",
      }}
    />
  );
}
