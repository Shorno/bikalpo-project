import { notFound } from "next/navigation";
import { StorefrontProductDetailsView } from "@/components/features/products/public-product-details-view";
import type { DetailVariant } from "@/components/features/products/trade-product-detail-client";
import {
  getWarehouseStoreDashboardUrl,
  withCustomerStorefrontPreview,
} from "@/lib/customer-storefront-preview";
import { getWarehouseProductDetail } from "@/lib/public-data";
import { formatProductCode } from "@/lib/storefront-product-details";
import type { WarehouseStorefrontProductDetail } from "@/types/warehouse-storefront";

interface WarehouseProductDetailPageProps {
  warehouseSlug: string;
  productSlug: string;
  storefrontPath: string;
  cartPath: string;
  /** Warehouse owner viewing their own storefront from My Store. */
  previewMode?: boolean;
}

export async function WarehouseProductDetailPage({
  warehouseSlug,
  productSlug,
  storefrontPath,
  cartPath,
  previewMode = false,
}: WarehouseProductDetailPageProps) {
  const detail = await getWarehouseProductDetail(warehouseSlug, productSlug);

  if (!detail?.product || !detail.product.category || !detail.warehouse) {
    notFound();
  }

  const product = detail.product as WarehouseStorefrontProductDetail;
  const warehouseName =
    detail.warehouse.warehouseName || detail.warehouse.name || "Warehouse";
  const storeHref = withCustomerStorefrontPreview(storefrontPath, previewMode);
  const categoryHref = withCustomerStorefrontPreview(
    `${storefrontPath}?category=${encodeURIComponent(product.category.slug)}`,
    previewMode,
  );
  const productCode = formatProductCode(product.id);
  const variants: DetailVariant[] = product.variants.map((variant) => ({
    id: variant.id,
    sku: variant.sku,
    unitLabel: variant.unitLabel || variant.quantitySelectorLabel || "Unit",
    price: String(variant.retailPrice),
    offer: variant.offer ?? null,
    weightKg: variant.weightKg == null ? null : String(variant.weightKg),
    packagingType: variant.packagingType,
    origin: variant.origin,
    shelfLife: variant.shelfLife,
    orderMin: variant.orderMin == null ? null : String(variant.orderMin),
    orderMax: variant.orderMax == null ? null : String(variant.orderMax),
    orderIncrement:
      variant.orderIncrement == null ? null : String(variant.orderIncrement),
    orderUnit: variant.orderUnit,
    quantitySelectorOptions: variant.quantitySelectorOptions,
    sortOrder: variant.sortOrder,
    stockQuantity: variant.availableQty,
    variantType: variant.variantType,
    packType: variant.packType,
    isActive: variant.isActive,
    cylinderSale: variant.cylinderSale
      ? {
          ...variant.cylinderSale,
          newUnitPrice: variant.retailPrice,
          effectiveExchangeUnitPrice: Math.max(
            0,
            variant.retailPrice - variant.cylinderSale.exchangeCreditAmount,
          ),
        }
      : null,
  }));

  return (
    <StorefrontProductDetailsView
      product={{
        id: product.id,
        code: productCode,
        name: product.name,
        image: product.image,
        size: product.size || variants[0]?.unitLabel || "Unit",
        description: product.description,
        shortDescription: product.shortDescription,
        features: product.features,
        inStock: product.inStock,
        category: product.category,
        subCategory: product.subCategory,
        brand: product.brand,
      }}
      variants={variants}
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: warehouseName, href: storeHref },
        { label: product.category.name, href: categoryHref },
        { label: productCode },
      ]}
      categoryHref={categoryHref}
      previewMode={previewMode}
      previewBackHref={getWarehouseStoreDashboardUrl()}
      purchase={{
        kind: "warehouse",
        product,
        warehouseSlug,
        cartPath,
      }}
      reviewStats={detail.reviewStats}
    />
  );
}
