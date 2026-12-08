"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { orpc } from "@/utils/orpc";
import {
  type StoreIdentityDraft,
  type StoreIdentityOptions,
  StoreIdentityPicker,
  type StoreIdentitySelection,
} from "./store-identity-picker";

export type StoreKind = "shop" | "warehouse";

/** The seller's identity endpoints, by portal. */
export function storeIdentityApi(kind: StoreKind) {
  const api = (kind === "shop" ? orpc.shopOwner : orpc.warehouse) as any;
  return kind === "shop"
    ? {
        queryKey: ["shopOwner", "getShopIdentityOptions"],
        options: () =>
          api.getShopIdentityOptions.call() as Promise<StoreIdentityOptions>,
        createSubCategory: (input: { categoryId: number; name: string }) =>
          api.createShopSubCategory.call(input),
        createCoreProduct: (input: {
          categoryId: number;
          subCategoryId: number | null;
          name: string;
        }) => api.createShopCoreProduct.call(input),
        draftConfiguration: (input: {
          categoryId: number | null;
          subCategoryId: number | null;
        }) => api.getShopDraftConfiguration.call(input),
      }
    : {
        queryKey: ["warehouse", "getWarehouseIdentityOptions"],
        options: () =>
          api.getWarehouseIdentityOptions.call() as Promise<StoreIdentityOptions>,
        createSubCategory: (input: { categoryId: number; name: string }) =>
          api.createWarehouseSubCategory.call(input),
        createCoreProduct: (input: {
          categoryId: number;
          subCategoryId: number | null;
          name: string;
        }) => api.createWarehouseCoreProduct.call(input),
        draftConfiguration: (input: {
          categoryId: number | null;
          subCategoryId: number | null;
        }) => api.getWarehouseDraftConfiguration.call(input),
      };
}

/**
 * Editable Type / Category / Sub category / Core identity for a seller's
 * catalog Add page. Choosing or adding a core identity opens its Add page.
 */
export function StoreCatalogIdentity({
  kind,
  addHref,
  initial,
  onDraftChange,
}: {
  kind: StoreKind;
  addHref?: (coreProductId: number) => string;
  initial?: StoreIdentitySelection;
  /** Create Product: keep a new name on the page until the product saves. */
  onDraftChange?: (draft: StoreIdentityDraft) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const api = storeIdentityApi(kind);
  const optionsQuery = useQuery({
    queryKey: api.queryKey,
    queryFn: api.options,
  });

  if (optionsQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Loading catalog...
      </div>
    );
  }

  return (
    <StoreIdentityPicker
      key={initial?.coreProductId ?? "new"}
      options={optionsQuery.data}
      initial={initial}
      onDraftChange={onDraftChange}
      onCoreProductChosen={(coreProductId) => {
        if (addHref && coreProductId !== initial?.coreProductId) {
          router.push(addHref(coreProductId));
        }
      }}
      createSubCategory={async (input) => {
        const result = await api.createSubCategory(input);
        await queryClient.invalidateQueries({ queryKey: api.queryKey });
        return result.subCategory;
      }}
      createCoreProduct={async (input) => {
        const result = await api.createCoreProduct(input);
        await queryClient.invalidateQueries({ queryKey: api.queryKey });
        return result.coreProduct;
      }}
    />
  );
}

/** The picker as it starts from a core product's configuration. */
export function storeIdentityFromCore(core: any): StoreIdentitySelection {
  return {
    typeId: core?.category?.typeId ?? core?.category?.type?.id ?? null,
    categoryId: core?.categoryId ?? core?.category?.id ?? null,
    subCategoryId: core?.subCategoryId ?? core?.subCategory?.id ?? null,
    coreProductId: core?.id ?? null,
  };
}
