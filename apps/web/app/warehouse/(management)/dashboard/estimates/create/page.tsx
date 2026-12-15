"use client";

import { useSearchParams } from "next/navigation";
import { WarehouseEstimateEntry } from "@/components/features/estimates/warehouse-estimate-entry";

/**
 * The wholesaler makes an estimate itself, with no salesman, on the Create
 * Estimate layout from Rony's document (client 2026-12-14).
 */
export default function CreateWarehouseEstimatePage() {
  const searchParams = useSearchParams();
  return (
    <WarehouseEstimateEntry
      preselectedCustomerId={searchParams.get("customerId")}
    />
  );
}
