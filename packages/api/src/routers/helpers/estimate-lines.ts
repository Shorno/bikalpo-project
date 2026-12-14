import {
  orderLineProductCode,
  orderLineSaleType,
  orderLineSize,
} from "./product-codes";

/**
 * What an estimate line loads to show "Product - Brand", New/Exchange for
 * LPG, the size and the 13-digit Product ID (client 2026-12-13). Used as
 * `items: { with: ESTIMATE_LINE_WITH }`.
 */
export const ESTIMATE_LINE_WITH = {
  product: {
    columns: { id: true, name: true },
    with: {
      brand: { columns: { name: true } },
      coreProduct: { columns: { name: true, catalogCode: true } },
      category: {
        columns: { id: true },
        with: { type: { columns: { family: true } } },
      },
      variantPrices: {
        columns: {
          variantOptionId: true,
          brandId: true,
          saleTypePrices: true,
        },
      },
    },
  },
  variant: {
    columns: {
      sku: true,
      unitLabel: true,
      brandId: true,
      exchangeEnabled: true,
      sourceVariantOptionId: true,
    },
    with: {
      brand: { columns: { name: true } },
      sourceVariantOption: {
        columns: { skuCode: true, name: true, definition: true },
      },
    },
  },
} as const;

type LineProduct = {
  name: string;
  brand?: { name: string } | null;
  coreProduct?: { name: string | null; catalogCode: string | null } | null;
  category?: { type?: { family: string | null } | null } | null;
  variantPrices?: Array<{
    variantOptionId: number;
    brandId: number | null;
    saleTypePrices: unknown;
  }> | null;
};

type LineVariant = {
  unitLabel?: string | null;
  brandId: number | null;
  exchangeEnabled: boolean | null;
  sourceVariantOptionId: number | null;
  brand?: { name: string } | null;
  sourceVariantOption?: {
    skuCode: string | null;
    name: string;
    definition: unknown;
  } | null;
};

/** True when the product's Type is LPG, the only one sold New or Exchange. */
export function isLpgProduct(product: LineProduct | null | undefined) {
  return product?.category?.type?.family === "lpg";
}

/**
 * "Product - Brand", e.g. "LPG Gas Cylinder - Bashundhara". The Product
 * Name is the catalog one (core product), else the seller's own name.
 */
export function productBrandLabel(
  product: LineProduct | null | undefined,
  variant: LineVariant | null | undefined,
  fallback: string,
) {
  if (!product) return fallback;
  const name = product.coreProduct?.name?.trim() || product.name.trim();
  const brand = (variant?.brand?.name ?? product.brand?.name)?.trim();
  return [name, brand].filter(Boolean).join(" - ");
}

/**
 * The name an estimate line shows (client 2026-12-14). An LPG product's own
 * name already carries the brand ("Omera LPG Gas Cylinder"), so it is used as
 * is and New / Exchange follows it; other products stay "Product - Brand".
 */
export function estimateProductLabel(
  product: LineProduct | null | undefined,
  variant: LineVariant | null | undefined,
  fallback: string,
) {
  if (product && isLpgProduct(product)) {
    return product.name.trim() || fallback;
  }
  return productBrandLabel(product, variant, fallback);
}

/**
 * An estimate line with what the estimate pages show, for wholesaler and
 * retailer alike. An LPG line shows the New / Exchange it was estimated as.
 */
export function toEstimateLine<
  T extends {
    productName: string;
    productSize: string | null;
    product?: LineProduct | null;
    variant?: LineVariant | null;
  },
>({ product, ...item }: T) {
  const line = { ...item, product };
  return {
    ...item,
    productLabel: estimateProductLabel(product, item.variant, item.productName),
    /** New / Exchange, for LPG products only. */
    saleType: isLpgProduct(product) ? orderLineSaleType(line) : null,
    variantSize: orderLineSize(item),
    productCode: orderLineProductCode(line),
  };
}
