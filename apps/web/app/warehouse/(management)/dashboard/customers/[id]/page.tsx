"use client";

import { useParams } from "next/navigation";
import { CustomerDetailView } from "@/components/features/customers/customer-detail-view";

/** One customer, in the client's detail layout (review 2026-12-12). */
export default function CustomerDetailPage() {
  const params = useParams();
  return (
    <CustomerDetailView
      portal="warehouse"
      customerKey={decodeURIComponent(String(params.id))}
    />
  );
}
