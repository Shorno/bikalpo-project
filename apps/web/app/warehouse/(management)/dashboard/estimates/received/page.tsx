"use client";

import { WarehouseEstimateList } from "@/components/features/estimates/warehouse-estimate-list";

/** Purchase Management → Estimates: the estimates suppliers sent this wholesaler (client 2026-12-14). */
export default function WarehouseReceivedEstimatesPage() {
  return <WarehouseEstimateList side="received" />;
}
