"use client";

import { useParams } from "next/navigation";
import { ManualSupplierDetail } from "@/components/features/suppliers/manual-supplier-detail";

/** A wholesaler's supplier, same layout as the retailer's (client review 2026-12-12). */
export default function WarehouseSupplierDetailPage() {
  const params = useParams();
  return (
    <ManualSupplierDetail
      portal="warehouse"
      id={String(params.id)}
      listHref="/warehouse/dashboard/suppliers"
    />
  );
}
