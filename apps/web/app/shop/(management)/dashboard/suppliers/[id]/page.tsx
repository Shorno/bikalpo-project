"use client";

import { useParams } from "next/navigation";
import { ManualSupplierDetail } from "@/components/features/suppliers/manual-supplier-detail";

/** A retailer's manual supplier. Layout per client review 2026-12-12. */
export default function SupplierDetailPage() {
  const params = useParams();
  return (
    <ManualSupplierDetail
      portal="shop"
      id={String(params.id)}
      listHref="/dashboard/suppliers"
    />
  );
}
