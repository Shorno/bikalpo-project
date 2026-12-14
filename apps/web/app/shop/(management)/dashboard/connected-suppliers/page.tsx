"use client";

import { UserPlus } from "lucide-react";
import Link from "next/link";
import { SupplierListView } from "@/components/features/suppliers/supplier-list-view";
import { Button } from "@/components/ui/button";

/** Wholesalers the retailer is connected to. Layout per client review 2026-12-12. */
export default function ConnectedSuppliersPage() {
  return (
    <SupplierListView
      kind="connected"
      title="Connected Suppliers"
      detailBase="/dashboard/connected-suppliers"
      action={
        <Button asChild size="sm" variant="outline">
          <Link href="/dashboard/following">
            <UserPlus className="size-4" />
            Follow Wholesalers
          </Link>
        </Button>
      }
    />
  );
}
