"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SUPPLIER_PORTALS, type SupplierPortal } from "./supplier-portal";

export type SupplierFormValues = {
  name: string;
  company: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  creditLimit: string;
  returnPackAgreement: boolean;
  categoryId: number | null;
};

export const emptySupplierForm: SupplierFormValues = {
  name: "",
  company: "",
  contactPerson: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
  creditLimit: "0",
  returnPackAgreement: false,
  categoryId: null,
};

const NO_CATEGORY = "none";

/** Add or edit a manual supplier. Category = the product category supplied. */
export function SupplierFormDialog({
  open,
  onOpenChange,
  supplierId,
  initial,
  portal = "shop",
}: {
  portal?: SupplierPortal;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Set when editing. */
  supplierId?: number;
  initial?: SupplierFormValues;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<SupplierFormValues>(emptySupplierForm);

  useEffect(() => {
    if (open) setForm(initial ?? emptySupplierForm);
  }, [open, initial]);

  const api = SUPPLIER_PORTALS[portal];
  const { data: categoriesData } = useQuery({
    queryKey: [api.queryRoot, "supplierCategories"],
    queryFn: () => api.categories(),
    enabled: open,
  });
  const categories = categoriesData?.categories ?? [];

  const done = (message: string) => {
    queryClient.invalidateQueries({
      queryKey: [api.queryRoot, "supplierPage"],
    });
    queryClient.invalidateQueries({ queryKey: [api.queryRoot, "suppliers"] });
    toast.success(message);
    onOpenChange(false);
  };

  const save = useMutation({
    mutationFn: (values: SupplierFormValues) =>
      supplierId ? api.update(supplierId, values) : api.create(values),
    onSuccess: () => done(supplierId ? "Supplier updated" : "Supplier added"),
    onError: (error: Error) =>
      toast.error(error.message || "The supplier could not be saved"),
  });

  const set = <K extends keyof SupplierFormValues>(
    key: K,
    value: SupplierFormValues[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(form);
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {supplierId ? "Edit Supplier" : "Add Supplier"}
          </DialogTitle>
        </DialogHeader>
        <form className="mt-2 space-y-4" onSubmit={submit}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Supplier Name *">
              <Input
                onChange={(event) => set("name", event.target.value)}
                placeholder="e.g. ACI Ltd."
                required
                value={form.name}
              />
            </Field>
            <Field label="Category">
              <Select
                onValueChange={(value) =>
                  set(
                    "categoryId",
                    value === NO_CATEGORY ? null : Number(value),
                  )
                }
                value={form.categoryId ? String(form.categoryId) : NO_CATEGORY}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Product category supplied" />
                </SelectTrigger>
                {/* Popper keeps the list under the box inside the scrolling dialog. */}
                <SelectContent position="popper" className="max-h-72">
                  <SelectItem value={NO_CATEGORY}>No category</SelectItem>
                  {categories.map((item) => (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Phone">
              <Input
                inputMode="tel"
                onChange={(event) => set("phone", event.target.value)}
                placeholder="e.g. 01711-223344"
                value={form.phone}
              />
            </Field>
            <Field label="Email">
              <Input
                onChange={(event) => set("email", event.target.value)}
                placeholder="supplier@company.com"
                type="email"
                value={form.email}
              />
            </Field>
            <Field label="Location" wide>
              <Input
                onChange={(event) => set("address", event.target.value)}
                placeholder="e.g. Tejgaon Industrial Area, Dhaka"
                value={form.address}
              />
            </Field>
            <Field label="Company">
              <Input
                onChange={(event) => set("company", event.target.value)}
                placeholder="e.g. ACI Industries Ltd."
                value={form.company}
              />
            </Field>
            <Field label="Contact Person">
              <Input
                onChange={(event) => set("contactPerson", event.target.value)}
                placeholder="e.g. Mr. Karim"
                value={form.contactPerson}
              />
            </Field>
            <Field label="Credit Limit (৳)">
              <Input
                min="0"
                onChange={(event) => set("creditLimit", event.target.value)}
                placeholder="0"
                step="0.01"
                type="number"
                value={form.creditLimit}
              />
            </Field>
            <Field label="Notes">
              <Input
                onChange={(event) => set("notes", event.target.value)}
                placeholder="Internal notes"
                value={form.notes}
              />
            </Field>
            <label className="flex cursor-pointer items-center gap-2 sm:col-span-2">
              <input
                checked={form.returnPackAgreement}
                className="rounded border-gray-300"
                onChange={(event) =>
                  set("returnPackAgreement", event.target.checked)
                }
                type="checkbox"
              />
              <span className="text-sm">
                Return Pack Agreement (accepts empty pack returns)
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={save.isPending} type="submit">
              {supplierId ? "Save changes" : "Add Supplier"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  wide,
  children,
}: {
  label: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={wide ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}
