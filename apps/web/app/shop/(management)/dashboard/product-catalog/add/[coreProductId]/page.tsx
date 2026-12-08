"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import CoreProductConfigForm from "@/components/features/product/components/core-product-config-form";
import {
  sellerPriceInputs,
  sellerVariantPayload,
} from "@/components/features/product/components/product-delivery-pricing";
import {
  StoreCatalogIdentity,
  storeIdentityFromCore,
} from "@/components/features/product/components/store-catalog-identity";
import { StoreNewProductForm } from "@/components/features/product/components/store-new-product-form";
import { orpc } from "@/utils/orpc";

const CATALOG_URL = "/dashboard/product-catalog";
const PRODUCTS_URL = "/dashboard/products";

export default function RetailerCoreProductConfigPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const coreProductParam = useParams<{ coreProductId: string }>().coreProductId;
  const coreProductId = Number(coreProductParam);

  const configurationQuery = useQuery({
    queryKey: ["shopOwner", "getShopCoreConfiguration", { coreProductId }],
    queryFn: () =>
      (orpc.shopOwner as any).getShopCoreConfiguration.call({ coreProductId }),
    enabled: Number.isInteger(coreProductId) && coreProductId > 0,
  });

  const configureMutation = useMutation({
    mutationFn: (values: any) =>
      (orpc.shopOwner as any).configureShopCoreProducts.call({
        coreProductId,
        expectedVersion: configurationQuery.data?.version ?? null,
        details: values.template,
        publish: values.publish,
        brands: values.brands.map((brand: any) => ({
          brandId: brand.brandId,
          variants: brand.variants.map(sellerVariantPayload),
        })),
      }),
  });

  const data = configurationQuery.data;
  const managementUrl = `${CATALOG_URL}/${coreProductId}`;
  const currentBrands = data?.current ?? [];
  const presetBrands = data?.adminPreset?.brands ?? [];
  const configuration = data
    ? {
        core: data.core,
        template: {
          version: data.version,
          details: data.defaults,
        },
        brands: currentBrands
          .filter((brand: any) => brand.brandId)
          .map((brand: any) => ({
            brandId: brand.brandId,
            brandName:
              brand.brandName ||
              data.options.brands.find(
                (option: any) => option.id === brand.brandId,
              )?.name ||
              "Unknown brand",
            brandLogo:
              data.options.brands.find(
                (option: any) => option.id === brand.brandId,
              )?.logo ?? null,
            productId: brand.productId ?? brand.sourceProductId ?? 0,
            productName:
              brand.productName ??
              `${brand.brandName || data.core.name} ${data.core.name}`,
            productSlug: brand.productSlug ?? "",
            productImage: brand.productImage ?? data.core.image,
            status: brand.status ?? "active",
            variantOptions: brand.variants.map(
              (variant: any, index: number) => ({
                variantOptionId: variant.variantOptionId,
                variantOptionName:
                  variant.variantOptionName ??
                  data.options.variantOptions.find(
                    (option: any) => option.id === variant.variantOptionId,
                  )?.name ??
                  null,
                consumerPrice: "0",
                isActive: variant.isActive !== false,
                sortOrder: index,
                requiresDefinitionReview: variant.needsReview === true,
              }),
            ),
          })),
      }
    : undefined;

  const normalizedPreset = presetBrands.map((brand: any) => ({
    brandId: brand.brandId,
    variants: brand.variants.map((variant: any) => ({
      variantOptionId: variant.variantOptionId,
      consumerPrice: "0",
    })),
  }));
  const normalizedCurrent = currentBrands
    .filter((brand: any) => brand.status !== "inactive")
    .map((brand: any) => ({
      brandId: brand.brandId,
      variants: brand.variants
        .filter((variant: any) => variant.isActive !== false)
        .map((variant: any) => ({
          variantOptionId: variant.variantOptionId,
          consumerPrice: "0",
          ...sellerPriceInputs(variant),
          ...(variant.saleTypePrices
            ? { saleTypePrices: variant.saleTypePrices }
            : {}),
        })),
    }));

  const addHref = (id: number) => `${CATALOG_URL}/add/${id}`;

  // Create Product: one page like admin; the name saves with the product.
  if (coreProductParam === "new") {
    return (
      <StoreNewProductForm
        kind="shop"
        catalogUrl={CATALOG_URL}
        productsUrl={PRODUCTS_URL}
      />
    );
  }

  return (
    <CoreProductConfigForm
      coreProductId={coreProductId}
      adapter={{
        configuration,
        brands: data?.options?.brands ?? [],
        variantOptions: data?.options?.variantOptions ?? [],
        isLoading: configurationQuery.isLoading,
        isError: configurationQuery.isError,
        listHref:
          data?.core?.brandCreationMode === "single"
            ? managementUrl
            : CATALOG_URL,
        productEditHref: (productId) => `${PRODUCTS_URL}/${productId}/edit`,
        presetBrands:
          data?.adminPreset?.available && normalizedPreset.length > 0
            ? normalizedPreset
            : undefined,
        reloadPresetLabel: "Reload Admin Preset",
        // LPG: the client's Type × Size Variant Table instead of chips.
        lpgVariantTable: true,
        // Type, Category, Sub category and Core identity stay editable, as
        // in admin Create Product; a new core identity is store-only.
        renderIdentity: (core) => (
          <StoreCatalogIdentity
            kind="shop"
            addHref={addHref}
            initial={storeIdentityFromCore(core)}
          />
        ),
        onConfigure: async (values) => configureMutation.mutateAsync(values),
        // Created directly for this store; no admin request.
        onCreateBrand: async (name) =>
          (await orpc.shopOwner.createShopStoreBrand.call({ name })).brand,
        onCreateVariant: async (definition) =>
          orpc.shopOwner.createShopStoreVariant.call({
            coreProductId,
            definition,
          }),
        variantScopeLabel:
          "Only your store will see this variant. It is selected for this brand.",
        initialBrands:
          normalizedCurrent.length > 0 ? normalizedCurrent : normalizedPreset,
        onSaved: async () => {
          await queryClient.invalidateQueries({ queryKey: ["shopOwner"] });
          router.push(
            data?.core?.brandCreationMode === "single"
              ? managementUrl
              : PRODUCTS_URL,
          );
        },
      }}
    />
  );
}
