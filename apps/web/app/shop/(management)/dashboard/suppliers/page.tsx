"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { SupplierFormDialog } from "@/components/features/suppliers/supplier-form-dialog";
import { SupplierListView } from "@/components/features/suppliers/supplier-list-view";
import { Button } from "@/components/ui/button";

/** Retailer's own (manual) suppliers. Layout per client review 2026-12-12. */
export default function SuppliersPage() {
  const [adding, setAdding] = useState(false);

  return (
    <>
      <SupplierListView
        kind="manual"
        title="Suppliers"
        detailBase="/dashboard/suppliers"
        action={
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="size-4" />
            Add Supplier
          </Button>
        }
      />
      <SupplierFormDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}
