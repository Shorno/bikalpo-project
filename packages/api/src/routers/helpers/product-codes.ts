import {
  type ProductCode,
  type ProductCodeVariant,
  productCodesFor,
} from "@bikalpo-project/db/product-code";
import { shortVariantLabel } from "./owner-product-list";

/**
 * Adds `productCodes` (the 13-digit code of every active size and Type) to a
 * product loaded with its core product and variant prices. Variant prices
 * need `exchangeEnabled` (see attachExchangeSettingsToVariantPrices) for
 * cylinders saved before the Variant Table.
 */
export function withProductCodes<
  T extends {
    status?: string | null;
    coreProduct?: { catalogCode?: string | null } | null;
    variantPrices?: ProductCodeVariant[] | null;
  },
>(product: T): T & { productCodes: ProductCode[] } {
  const inactiveProduct = product.status === "inactive";
  return {
    ...product,
    productCodes: productCodesFor(
      product.coreProduct?.catalogCode,
      (product.variantPrices ?? []).map((price) =>
        // An inactive product keeps showing the sizes it was saved with.
        inactiveProduct ? { ...price, isActive: true } : price,
      ),
    ),
  };
}

type OrderLineForCode = {
  /** "exchange" or "new", locked when the order was placed. */
  cylinderSaleMode?: string | null;
  product?: {
    coreProduct?: { catalogCode: string | null } | null;
    variantPrices?: Array<{
      variantOptionId: number;
      brandId: number | null;
      saleTypePrices: unknown;
    }> | null;
  } | null;
  variant?: {
    brandId: number | null;
    exchangeEnabled: boolean | null;
    sourceVariantOptionId: number | null;
    sourceVariantOption?: ProductCodeVariant["variantOption"];
  } | null;
};

/**
 * The 13-digit Product Code of one order line: its size and the Type it was
 * bought as (New or Exchange), the same code its barcode carries (client,
 * 2026-12). Null when the size has no size code.
 */
export function orderLineProductCode(line: OrderLineForCode): string | null {
  const variant = line.variant;
  const optionId = variant?.sourceVariantOptionId;
  if (!variant || optionId == null) return null;
  const prices = (line.product?.variantPrices ?? []).filter(
    (price) => price.variantOptionId === optionId,
  );
  const price =
    prices.find((row) => row.brandId === variant.brandId) ?? prices[0];
  const codes = productCodesFor(line.product?.coreProduct?.catalogCode, [
    {
      variantOptionId: optionId,
      exchangeEnabled: variant.exchangeEnabled,
      saleTypePrices:
        (price?.saleTypePrices as Record<string, string> | null) ?? null,
      variantOption: variant.sourceVariantOption,
    },
  ]);
  const boughtAs = line.cylinderSaleMode === "exchange" ? "Exchange" : "New";
  return (
    codes.find((code) => code.saleType === boughtAs) ??
    // Products sold without a Type have a single code.
    codes.find((code) => code.saleType === null) ??
    null
  )?.code ?? null;
}

type OrderLineForLabel = {
  productSize?: string | null;
  product?: { brand?: { name: string } | null } | null;
  variant?: {
    unitLabel?: string | null;
    brand?: { name: string } | null;
    sourceVariantOption?: Parameters<typeof shortVariantLabel>[0];
  } | null;
};

/**
 * An order line's variant as "Brand + Variant", e.g. "ACI + 50KG" (client,
 * 2026-12). The size is the short one the Products list shows.
 */
export function orderLineVariantLabel(line: OrderLineForLabel): string {
  const brand = line.variant?.brand?.name ?? line.product?.brand?.name;
  const size = shortVariantLabel(
    line.variant?.sourceVariantOption ?? null,
    line.productSize || line.variant?.unitLabel,
  );
  return [brand?.trim(), size === "—" ? null : size]
    .filter(Boolean)
    .join(" + ");
}
