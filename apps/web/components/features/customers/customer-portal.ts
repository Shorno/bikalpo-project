import { orpc } from "@/utils/orpc";

/**
 * Which portal a customer page belongs to. The retailer's customers are
 * consumers; the wholesaler's are retailers and other wholesalers. Both use
 * the same list and detail (client 2026-12-12).
 */
export type CustomerPortal = "shop" | "warehouse";

export type CustomerFormValues = {
  name: string;
  phone: string;
  address: string;
};

type PortalConfig = {
  listHref: string;
  detailHref: (key: string) => string;
  /** Add New: both portals keep their existing hand-added customer book. */
  create: (values: CustomerFormValues) => Promise<unknown>;
  /** Action panel's Add Purchase: a sale to this customer starts at POS. */
  addPurchaseHref: string;
};

export const CUSTOMER_PORTALS: Record<CustomerPortal, PortalConfig> = {
  shop: {
    listHref: "/dashboard/customers",
    detailHref: (key) => `/dashboard/customers/${encodeURIComponent(key)}`,
    create: (values) =>
      orpc.retailerPos.createCustomer.call({
        name: values.name,
        phone: values.phone,
        address: values.address || undefined,
      }),
    addPurchaseHref: "/dashboard/pos",
  },
  warehouse: {
    listHref: "/warehouse/dashboard/customers",
    detailHref: (key) =>
      `/warehouse/dashboard/customers/${encodeURIComponent(key)}`,
    create: (values) =>
      orpc.warehousePos.createCustomer.call({
        name: values.name,
        phone: values.phone,
        address: values.address || undefined,
        customerType: "retail",
      }),
    addPurchaseHref: "/warehouse/dashboard/pos",
  },
};

/** One cache root for every customer page query. */
export const CUSTOMER_QUERY_ROOT = "customerPage";
