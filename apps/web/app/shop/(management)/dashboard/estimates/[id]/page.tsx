"use client";

import { useParams } from "next/navigation";
import { RetailerEstimateDetail } from "@/components/features/estimates/retailer-estimate-detail";

/** One estimate a wholesaler sent the retailer, to Accept or Reject (client 2026-12-14). */
export default function RetailerEstimateDetailPage() {
  const params = useParams();
  return <RetailerEstimateDetail id={Number(params.id)} />;
}
