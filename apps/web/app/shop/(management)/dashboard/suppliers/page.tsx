"use client";

import { ManualSupplierList } from "@/components/features/suppliers/manual-supplier-list";

/** Retailer's own (manual) suppliers. Layout per client review 2026-12-12. */
export default function SuppliersPage() {
  return <ManualSupplierList portal="shop" detailBase="/dashboard/suppliers" />;
}
