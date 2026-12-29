"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import { orpc } from "@/utils/orpc";
import CoreProductConfigForm, {
  type CoreProductConfigSubmit,
} from "./core-product-config-form";
import { sellerVariantPayload } from "./product-delivery-pricing";
import {
  StoreCatalogIdentity,
  type StoreKind,
  storeIdentityApi,
  notifyApprovalRequested,
} from "./store-catalog-identity";
import type { StoreIdentityDraft } from "./store-identity-picker";

const EMPTY_DRAFT: StoreIdentityDraft = {
  typeId: null,
  categoryId: null,
  subCategoryId: null,
  name: "",
  keepBrandInName: false,
};

function slugOf(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Saves the brands and details for a product name that now exists. */
function configureStoreProduct(
  kind: StoreKind,
  coreProductId: number,
  values: CoreProductConfigSubmit,
) {
  const payload = {
    coreProductId,
    expectedVersion: null,
    details: values.template,
    publish: values.publish,
    brands: values.brands.map((brand) => ({
      brandId: brand.brandId,
      variants: brand.variants.map(sellerVariantPayload),
    })),
  };
  return kind === "shop"
    ? (orpc.shopOwner as any).configureShopCoreProducts.call(payload)
    : (orpc.warehouse as any).configureWarehouseCoreProducts.call({
        ...payload,
        variantAliases: [],
      });
}

/**
 * Retailer and wholesaler Create Product: one page, like admin Create
 * Product (client 2026-12-08). Type, Category, Sub category and
 * Product Name sit at the top of the full form; the name is only saved,
 * store-only, when the product is saved.
 */
export function StoreNewProductForm({
  kind,
  catalogUrl,
  productsUrl,
}: {
  kind: StoreKind;
  catalogUrl: string;
  productsUrl: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const api = storeIdentityApi(kind);
  const portalKey = kind === "shop" ? "shopOwner" : "warehouse";
  const [draft, setDraft] = useState<StoreIdentityDraft>(EMPTY_DRAFT);
  // The name saved by an earlier, failed save: a retry reuses it.
  const savedCore = useRef<{
    id: number;
    name: string;
    categoryId: number;
    subCategoryId: number | null;
  } | null>(null);
  const createdCoreId = useRef<number | null>(null);

  const draftQuery = useQuery({
    queryKey: [
      portalKey,
      "draftConfiguration",
      { categoryId: draft.categoryId, subCategoryId: draft.subCategoryId },
    ],
    queryFn: () =>
      api.draftConfiguration({
        categoryId: draft.categoryId,
        subCategoryId: draft.subCategoryId,
      }),
    // Keep the form on screen while the next category loads.
    placeholderData: (previous) => previous,
  });

  const data = draftQuery.data as any;
  const brandNames = ((data?.options?.brands ?? []) as { name: string }[]).map(
    (row) => row.name,
  );
  const configuration = useMemo(
    () =>
      data
        ? {
            core: { ...data.core, name: draft.name, slug: slugOf(draft.name) },
            template: { version: null, details: undefined as any },
            brands: [],
          }
        : undefined,
    [data, draft.name],
  );

  const onDraftChange = useCallback((next: StoreIdentityDraft) => {
    setDraft((current) =>
      current.typeId === next.typeId &&
      current.categoryId === next.categoryId &&
      current.subCategoryId === next.subCategoryId &&
      current.name === next.name &&
      current.keepBrandInName === next.keepBrandInName
        ? current
        : next,
    );
  }, []);

  const saveProductName = async () => {
    if (!draft.categoryId) throw new Error("Select a category");
    if (!draft.name) throw new Error("Enter a product name");
    const previous = savedCore.current;
    if (
      previous &&
      previous.name === draft.name &&
      previous.categoryId === draft.categoryId &&
      previous.subCategoryId === draft.subCategoryId
    ) {
      return previous.id;
    }
    const result = await api.createCoreProduct({
      categoryId: draft.categoryId,
      subCategoryId: draft.subCategoryId,
      name: draft.name,
      keepBrandInName: draft.keepBrandInName,
    });
    savedCore.current = {
      id: result.coreProduct.id,
      name: draft.name,
      categoryId: draft.categoryId,
      subCategoryId: draft.subCategoryId,
    };
    return result.coreProduct.id as number;
  };

  const brandsUnavailableReason = !draft.categoryId
    ? "Select a category and enter the product name to add brands."
    : !draft.name
      ? "Enter the product name to add brands."
      : undefined;

  return (
    <CoreProductConfigForm
      coreProductId={0}
      adapter={{
        configuration,
        brands: data?.options?.brands ?? [],
        variantOptions: data?.options?.variantOptions ?? [],
        isLoading: draftQuery.isLoading,
        isError: draftQuery.isError,
        listHref: catalogUrl,
        productEditHref: (productId) => `${productsUrl}/${productId}/edit`,
        // LPG: the client's Type × Size Variant Table instead of chips.
        lpgVariantTable: true,
        heading: { crumb: "New product", title: draft.name || "New product" },
        identityDescription:
          "Write only what the product is, like LPG Cylinder. Pick its brand below.",
        brandsUnavailableReason,
        renderIdentity: () => (
          <StoreCatalogIdentity
            kind={kind}
            onDraftChange={onDraftChange}
            onExistingChosen={(id) => router.push(`${catalogUrl}/add/${id}`)}
            brandNames={brandNames}
          />
        ),
        onConfigure: async (values) => {
          const coreProductId = await saveProductName();
          createdCoreId.current = coreProductId;
          return notifyApprovalRequested(
            await configureStoreProduct(kind, coreProductId, values),
          );
        },
        // Created directly for this store; no admin request.
        onCreateBrand: async (name) =>
          kind === "shop"
            ? (await orpc.shopOwner.createShopStoreBrand.call({ name })).brand
            : (await orpc.warehouse.createWarehouseStoreBrand.call({ name }))
                .brand,
        onCreateVariant: async (definition) => {
          if (!draft.categoryId) throw new Error("Select a category first");
          const input = { categoryId: draft.categoryId, definition };
          return kind === "shop"
            ? orpc.shopOwner.createShopStoreVariant.call(input as any)
            : orpc.warehouse.createWarehouseStoreVariant.call(input as any);
        },
        variantScopeLabel:
          "Only your store will see this variant. It is selected for this brand.",
        onSaved: async () => {
          await queryClient.invalidateQueries({ queryKey: [portalKey] });
          const id = createdCoreId.current;
          router.push(
            data?.core?.brandCreationMode === "single" && id
              ? `${catalogUrl}/${id}`
              : productsUrl,
          );
        },
      }}
    />
  );
}
