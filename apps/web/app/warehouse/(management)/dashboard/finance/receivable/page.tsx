"use client";

import { ReceivableView } from "@/components/features/customers/receivable-view";

/** Retailers and wholesalers who owe the wholesaler (client 2026-12-23). */
export default function ReceivablePage() {
  return <ReceivableView portal="warehouse" />;
}
