"use client";

import { useParams } from "next/navigation";
import { SupplierDetailRoute } from "@/components/features/suppliers/supplier-detail-route";

/** A wholesaler's supplier, manual or a platform wholesaler (client 2026-12-14). */
export default function SupplierDetailPage() {
  const params = useParams();
  return (
    <SupplierDetailRoute
      portal="warehouse"
      id={String(params.id)}
      listHref="/warehouse/dashboard/suppliers"
    />
  );
}
