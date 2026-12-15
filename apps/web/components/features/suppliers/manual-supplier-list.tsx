"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SupplierFormDialog } from "./supplier-form-dialog";
import { SupplierListView } from "./supplier-list-view";
import type { SupplierPortal } from "./supplier-portal";

/**
 * The Suppliers list with Add Supplier, for the retailer and the wholesaler
 * alike: manual suppliers and the platform wholesalers bought from, in one
 * list (client review 2026-12-14). `SupplierDetailRoute` opens either kind.
 */
export function ManualSupplierList({
  portal,
  detailBase,
}: {
  portal: SupplierPortal;
  detailBase: string;
}) {
  const [adding, setAdding] = useState(false);

  return (
    <>
      <SupplierListView
        portal={portal}
        kind="all"
        title="Suppliers"
        detailBase={detailBase}
        action={
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="size-4" />
            Add Supplier
          </Button>
        }
      />
      <SupplierFormDialog
        portal={portal}
        open={adding}
        onOpenChange={setAdding}
      />
    </>
  );
}
