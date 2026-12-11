"use client";

import { useParams } from "next/navigation";
import { SupplierDetailView } from "@/components/features/suppliers/supplier-detail-view";

/**
 * A connected wholesaler's detail. Layout per client review 2026-12-12; the
 * action panel's Purchase opens the wholesaler's store.
 */
export default function ConnectedSupplierDetailPage() {
  const params = useParams();
  const warehouseId = decodeURIComponent(String(params.id));

  return (
    <SupplierDetailView
      kind="connected"
      id={warehouseId}
      backHref="/dashboard/connected-suppliers"
    />
  );
}
