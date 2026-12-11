import { orpc } from "@/utils/orpc";
import type { SupplierFormValues } from "./supplier-form-dialog";

/**
 * Which portal a supplier page belongs to. The retailer (shop) has manual
 * Suppliers and Connected Suppliers; the wholesaler (warehouse) has manual
 * Suppliers. Both use the same list and detail layout (client 2026-12-12).
 */
export type SupplierPortal = "shop" | "warehouse";
export type SupplierKind = "manual" | "connected";

export type SupplierListInput = {
  kind: SupplierKind;
  search?: string;
  status?: "active" | "inactive";
  name?: string;
  dateFrom?: string;
};

type ListResult = Awaited<
  ReturnType<typeof orpc.shopOwner.getSupplierPageList.call>
>;
type DetailResult = Awaited<
  ReturnType<typeof orpc.shopOwner.getSupplierPageDetail.call>
>;

type PortalApi = {
  /** First query-key segment, so each portal caches its own data. */
  queryRoot: string;
  list: (input: SupplierListInput) => Promise<ListResult>;
  detail: (kind: SupplierKind, id: string) => Promise<DetailResult>;
  categories: () => Promise<{ categories: { id: number; name: string }[] }>;
  create: (values: SupplierFormValues) => Promise<unknown>;
  update: (
    id: number,
    values: Partial<SupplierFormValues> & {
      name: string;
      status?: "active" | "suspended";
    },
  ) => Promise<unknown>;
  remove: (id: number) => Promise<unknown>;
  /** Where the action panel's Payment goes for a manual supplier. */
  payHref: string;
  /** Where the action panel's Purchase goes for a manual supplier. */
  purchaseHref: (supplierId: string) => string;
};

export const SUPPLIER_PORTALS: Record<SupplierPortal, PortalApi> = {
  shop: {
    queryRoot: "shopOwner",
    list: (input) => orpc.shopOwner.getSupplierPageList.call(input),
    detail: (kind, id) =>
      orpc.shopOwner.getSupplierPageDetail.call({ kind, id }),
    categories: () => orpc.shopOwner.getSupplierCategories.call({}),
    create: (values) => orpc.shopOwner.createSupplier.call(values),
    update: (id, values) =>
      orpc.shopOwner.updateSupplier.call({ ...values, id }),
    remove: (id) => orpc.shopOwner.deleteSupplier.call({ id }),
    payHref: "/dashboard/finance/payable",
    purchaseHref: (id) => `/dashboard/stock/add?supplier=${id}`,
  },
  warehouse: {
    queryRoot: "warehouse",
    list: ({ kind: _kind, ...input }) =>
      orpc.warehouse.getSupplierPageList.call(input),
    detail: (_kind, id) => orpc.warehouse.getSupplierPageDetail.call({ id }),
    categories: () => orpc.warehouse.getSupplierCategories.call({}),
    create: (values) =>
      orpc.warehouse.createSupplier.call({
        ...values,
        categoryId: values.categoryId ?? undefined,
      }),
    update: (id, values) =>
      orpc.warehouse.updateSupplier.call({ ...values, id }),
    remove: (id) => orpc.warehouse.deleteSupplier.call({ id }),
    payHref: "/warehouse/dashboard/finance/payable",
    purchaseHref: (id) => `/warehouse/dashboard/quick-purchase?supplier=${id}`,
  },
};
