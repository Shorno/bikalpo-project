"use client";

import { WarehouseEstimateList } from "@/components/features/estimates/warehouse-estimate-list";

/** Sales Management → Estimates: the estimates the wholesaler sent (client 2026-12-14). */
export default function WarehouseSentEstimatesPage() {
  return <WarehouseEstimateList side="sent" />;
}
