"use client";

import { MyWarehousesView } from "@/components/features/suppliers/my-warehouses-view";

/**
 * Other wholesalers this wholesaler is connected to, or asked to connect to.
 * Same page as the retailer's My Warehouses (user, 2026-12-12).
 */
export default function WarehouseMyWarehousesPage() {
  return <MyWarehousesView portal="warehouse" />;
}
