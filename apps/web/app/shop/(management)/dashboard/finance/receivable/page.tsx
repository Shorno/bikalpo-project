"use client";

import { ReceivableView } from "@/components/features/customers/receivable-view";

/** Consumers who owe the retailer (client 2026-12-23). */
export default function ReceivablePage() {
  return <ReceivableView portal="shop" />;
}
