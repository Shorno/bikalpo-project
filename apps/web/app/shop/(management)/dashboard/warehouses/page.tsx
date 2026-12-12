"use client";

import { MyWarehousesView } from "@/components/features/suppliers/my-warehouses-view";

/** Wholesalers the retailer is connected to, or asked to connect to. */
export default function MyWarehousesPage() {
  return <MyWarehousesView portal="shop" />;
}
