"use client";

import { CustomerListView } from "@/components/features/customers/customer-list-view";

/** The wholesaler's customers (retailers and wholesalers), per client review 2026-12-12. */
export default function CustomersPage() {
  return <CustomerListView portal="warehouse" />;
}
