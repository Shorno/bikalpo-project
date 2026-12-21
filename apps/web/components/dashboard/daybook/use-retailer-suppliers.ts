"use client";

import { useQuery } from "@tanstack/react-query";
import type { DaybookExpenseScope } from "@/components/dashboard/daybook/daybook-expense-ledger";
import { orpc } from "@/utils/orpc";

export type RetailerSupplierOption = {
  company?: string | null;
  currentPayable: number;
  id: number;
  name: string;
  phone?: string | null;
};

export function useRetailerSuppliers(scope: DaybookExpenseScope) {
  const shopSuppliersQuery = useQuery({
    enabled: scope === "retailer",
    queryKey: ["shopOwner", "suppliers", "daybook-selector"],
    queryFn: () =>
      orpc.shopOwner.getSuppliers.call({
        status: "active",
      }),
    staleTime: 0,
  });
  const warehouseSuppliersQuery = useQuery({
    enabled: scope === "warehouse",
    queryKey: ["warehouse", "suppliers", "daybook-selector"],
    queryFn: () =>
      orpc.warehouse.getSuppliers.call({
        status: "active",
      }),
    staleTime: 0,
  });
  const data =
    scope === "warehouse"
      ? warehouseSuppliersQuery.data
      : shopSuppliersQuery.data;

  return (data?.suppliers ?? []).map((supplier) => ({
    company: supplier.company,
    currentPayable: Number(supplier.currentPayable ?? 0),
    id: supplier.id,
    name: supplier.name,
    phone: supplier.phone,
  })) satisfies RetailerSupplierOption[];
}

/**
 * Online suppliers: the wholesalers this business orders from on Bikalpo
 * (client 2026-12-21, for the Bill's supplier list).
 */
export function useConnectedSuppliers(scope: DaybookExpenseScope) {
  const query = useQuery({
    queryKey: [scope, "suppliers", "daybook-connected"],
    queryFn: () =>
      scope === "warehouse"
        ? orpc.warehouse.getSupplierPageList.call({ kind: "connected" })
        : orpc.shopOwner.getSupplierPageList.call({ kind: "connected" }),
  });

  return (query.data?.suppliers ?? []).map((supplier) => ({
    id: supplier.key,
    name: supplier.name,
    phone: supplier.phone,
  }));
}
