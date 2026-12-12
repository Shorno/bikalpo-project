"use client";

import { CustomerListView } from "@/components/features/customers/customer-list-view";

/** The retailer's customers (consumers). Layout per client review 2026-12-12. */
export default function CustomersPage() {
  return <CustomerListView portal="shop" />;
}
