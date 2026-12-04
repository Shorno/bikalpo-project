"use client";

import type { OwnerProductDetail } from "@bikalpo-project/api/routers/helpers/owner-product-detail";
import { useParams } from "next/navigation";
import type { PrintLabelProduct } from "@/components/features/labels/print-label-model";
import { OwnerProductView } from "@/components/features/product/owner-product-view";
import { orpc } from "@/utils/orpc";

const WH = "/warehouse/dashboard";

/** The wholesaler's own product: catalog content plus Pricing, Stock, History. */
export default function WarehouseProductDetailPage() {
  const productId = Number(useParams<{ productId: string }>().productId);
  return (
    <OwnerProductView
      productId={productId}
      queryKey={["warehouse", "getOwnerProductDetail"]}
      fetchDetail={(input) =>
        (orpc.warehouse as any).getOwnerProductDetail.call(
          input,
        ) as Promise<OwnerProductDetail>
      }
      listUrl={`${WH}/products`}
      editHref={(id) => `${WH}/products/${id}/edit`}
      fetchPrintLabels={(input) =>
        (orpc.warehouse as any).getPrintLabels.call(input) as Promise<
          PrintLabelProduct[]
        >
      }
    />
  );
}
