"use client";

import { useParams } from "next/navigation";
import { InvoicingDetail } from "../_components/invoicing-detail";

/** One order's invoicing, opened from the Invoicing list (client 2026-12-14). */
export default function InvoicingDetailPage() {
  const params = useParams();
  return <InvoicingDetail orderId={Number(params.orderId)} />;
}
