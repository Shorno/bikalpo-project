"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, MoreHorizontal, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  type SupplierDetailSupplier,
  SupplierDetailView,
} from "./supplier-detail-view";
import { SupplierFormDialog } from "./supplier-form-dialog";
import { SUPPLIER_PORTALS, type SupplierPortal } from "./supplier-portal";

/**
 * A manual supplier's detail with Edit, Activate/Deactivate and Delete, for
 * the retailer and the wholesaler alike (client review 2026-12-12).
 */
export function ManualSupplierDetail({
  portal,
  id,
  listHref,
}: {
  portal: SupplierPortal;
  id: string;
  listHref: string;
}) {
  const api = SUPPLIER_PORTALS[portal];
  const router = useRouter();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<SupplierDetailSupplier | null>(null);

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: [api.queryRoot, "supplierPage"],
    });

  const setStatus = useMutation({
    mutationFn: (input: { name: string; status: "active" | "suspended" }) =>
      api.update(Number(id), input),
    onSuccess: () => {
      refresh();
      toast.success("Status updated");
    },
    onError: (error: Error) =>
      toast.error(error.message || "The status could not be changed"),
  });

  const remove = useMutation({
    mutationFn: () => api.remove(Number(id)),
    onSuccess: () => {
      refresh();
      toast.success("Supplier deleted");
      router.push(listHref);
    },
    onError: (error: Error) =>
      toast.error(error.message || "The supplier could not be deleted"),
  });

  return (
    <>
      <SupplierDetailView
        portal={portal}
        kind="manual"
        id={id}
        backHref={listHref}
        actions={(supplier) => (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditing(supplier)}
            >
              <Pencil className="size-4" />
              Edit
            </Button>
            {supplier.status === "active" ? (
              <Button
                size="sm"
                variant="outline"
                disabled={setStatus.isPending}
                onClick={() =>
                  setStatus.mutate({ name: supplier.name, status: "suspended" })
                }
              >
                <Ban className="size-4" />
                Deactivate
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={setStatus.isPending}
                onClick={() =>
                  setStatus.mutate({ name: supplier.name, status: "active" })
                }
              >
                <ShieldCheck className="size-4" />
                Activate
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon"
                  variant="outline"
                  className="size-8"
                  aria-label="More actions"
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  variant="destructive"
                  disabled={remove.isPending}
                  onSelect={() => {
                    if (window.confirm(`Delete ${supplier.name}?`))
                      remove.mutate();
                  }}
                >
                  <Trash2 className="size-4" />
                  Delete supplier
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      />
      <SupplierFormDialog
        portal={portal}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        supplierId={Number(id)}
        initial={editing?.form ?? undefined}
      />
    </>
  );
}
