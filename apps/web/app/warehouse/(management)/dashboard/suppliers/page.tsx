"use client";

import { ManualSupplierList } from "@/components/features/suppliers/manual-supplier-list";

/** Wholesaler's suppliers, same layout as the retailer's (client review 2026-12-12). */
export default function WarehouseSuppliersPage() {
  return (
    <ManualSupplierList
      portal="warehouse"
      detailBase="/warehouse/dashboard/suppliers"
    />
  );
}
