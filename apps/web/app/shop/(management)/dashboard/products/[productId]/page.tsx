"use client";

import { useParams } from "next/navigation";
import { OwnerProductView } from "@/components/features/product/owner-product-view";
import { orpc } from "@/utils/orpc";

/** The retailer's own product: catalog content plus Pricing, Stock, History. */
export default function ShopProductDetailPage() {
  const productId = Number(useParams<{ productId: string }>().productId);
  return (
    <OwnerProductView
      productId={productId}
      queryKey={["shopOwner", "getOwnerProductDetail"]}
      fetchDetail={(input) => orpc.shopOwner.getOwnerProductDetail.call(input)}
      listUrl="/dashboard/products"
      editHref={(id) => `/dashboard/products/${id}/edit`}
      fetchPrintLabels={(input) => orpc.shopOwner.getPrintLabels.call(input)}
    />
  );
}
