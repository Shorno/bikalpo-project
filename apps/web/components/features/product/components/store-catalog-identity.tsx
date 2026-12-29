"use client";

import { toast } from "sonner";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { orpc } from "@/utils/orpc";
import {
  type StoreIdentityDraft,
  type StoreIdentityOptions,
  StoreIdentityPicker,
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
          keepBrandInName?: boolean;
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
          keepBrandInName?: boolean;
        }) => api.createWarehouseCoreProduct.call(input),
        draftConfiguration: (input: {
          categoryId: number | null;
          subCategoryId: number | null;
        }) => api.getWarehouseDraftConfiguration.call(input),
      };
}

/**
 * Type / Category / Sub category / Product Name pickers of seller Create
 * Product. Catalog Add shows them locked instead (Phase 4).
 */
export function StoreCatalogIdentity({
  kind,
  onDraftChange,
  onExistingChosen,
  brandNames,
}: {
  kind: StoreKind;
  /** Create Product: keep a new name on the page until the product saves. */
  onDraftChange?: (draft: StoreIdentityDraft) => void;
  /** A Product Name that already exists: add a brand to that product. */
  onExistingChosen?: (coreProductId: number) => void;
  /** Brands to look for in a new Product Name. */
  brandNames?: readonly string[];
}) {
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
      options={optionsQuery.data}
      onDraftChange={onDraftChange}
      onCoreProductChosen={onExistingChosen}
      brandNames={brandNames}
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

/**
 * A product the seller created goes to admin for approval on its first save
 * (Phase 4). The save result says when a request was sent.
 */
export function notifyApprovalRequested(result: unknown) {
  if ((result as { approvalRequested?: boolean } | null)?.approvalRequested) {
    toast.info("Sent to admin for approval", {
      description:
        "It is in your store now. Once admin approves it, it joins the Product Catalog.",
    });
  }
  return result;
}
