"use client";

import { Link2 } from "lucide-react";
import Link from "next/link";
import { SupplierListView } from "@/components/features/suppliers/supplier-list-view";
import { Button } from "@/components/ui/button";

/**
 * Other wholesalers this wholesaler buys from. Same page as the retailer's
 * Connected Suppliers (user, 2026-12-12).
 */
export default function WarehouseConnectedSuppliersPage() {
  return (
    <SupplierListView
      portal="warehouse"
      kind="connected"
      title="Connected Suppliers"
      detailBase="/warehouse/dashboard/connected-suppliers"
      action={
        <Button asChild size="sm" variant="outline">
          <Link href="/warehouse/dashboard/warehouses">
            <Link2 className="size-4" />
            Manage Connections
          </Link>
        </Button>
      }
    />
  );
}
