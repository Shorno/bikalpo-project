"use client";

import { useParams } from "next/navigation";
import { WarehouseEstimateDetail } from "@/components/features/estimates/warehouse-estimate-detail";

/** One estimate, in the client's Estimate Info layout (2026-12-13). */
export default function WarehouseEstimateDetailPage() {
  const params = useParams();
  return <WarehouseEstimateDetail id={Number(params.id)} />;
}
