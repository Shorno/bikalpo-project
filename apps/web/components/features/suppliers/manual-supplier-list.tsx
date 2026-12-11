"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SupplierFormDialog } from "./supplier-form-dialog";
import { SupplierListView } from "./supplier-list-view";
import type { SupplierPortal } from "./supplier-portal";

/**
 * Manual Suppliers list with Add Supplier, for the retailer and the
 * wholesaler alike (client review 2026-12-12).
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
        kind="manual"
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
