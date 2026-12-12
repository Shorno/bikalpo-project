"use client";

import { useParams } from "next/navigation";
import { SupplierDetailView } from "@/components/features/suppliers/supplier-detail-view";

/**
 * A connected wholesaler's detail, as on the retailer's Connected Suppliers;
 * the action panel's Purchase opens that wholesaler's store.
 */
export default function WarehouseConnectedSupplierDetailPage() {
  const params = useParams();
  const warehouseId = decodeURIComponent(String(params.id));

  return (
    <SupplierDetailView
      portal="warehouse"
      kind="connected"
      id={warehouseId}
      backHref="/warehouse/dashboard/connected-suppliers"
    />
  );
}
