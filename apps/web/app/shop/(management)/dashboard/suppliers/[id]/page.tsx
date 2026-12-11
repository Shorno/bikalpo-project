"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, MoreHorizontal, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  type SupplierDetailSupplier,
  SupplierDetailView,
} from "@/components/features/suppliers/supplier-detail-view";
import { SupplierFormDialog } from "@/components/features/suppliers/supplier-form-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { orpc } from "@/utils/orpc";

/** A manual supplier's detail. Layout per client review 2026-12-12. */
export default function SupplierDetailPage() {
  const params = useParams();
  const id = String(params.id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<SupplierDetailSupplier | null>(null);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["shopOwner", "supplierPage"] });

  const setStatus = useMutation({
    mutationFn: (input: { name: string; status: "active" | "suspended" }) =>
      orpc.shopOwner.updateSupplier.call({ id: Number(id), ...input }),
    onSuccess: () => {
      refresh();
      toast.success("Status updated");
    },
    onError: (error: Error) =>
      toast.error(error.message || "The status could not be changed"),
  });

  const remove = useMutation({
    mutationFn: () => orpc.shopOwner.deleteSupplier.call({ id: Number(id) }),
    onSuccess: () => {
      refresh();
      toast.success("Supplier deleted");
      router.push("/dashboard/suppliers");
    },
    onError: (error: Error) =>
      toast.error(error.message || "The supplier could not be deleted"),
  });

  return (
    <>
      <SupplierDetailView
        kind="manual"
        id={id}
        backHref="/dashboard/suppliers"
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
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        supplierId={Number(id)}
        initial={editing?.form ?? undefined}
      />
    </>
  );
}
