"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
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
import { orpc } from "@/utils/orpc";
import {
  CUSTOMER_PORTALS,
  CUSTOMER_QUERY_ROOT,
  type CustomerFormValues,
  type CustomerPortal,
} from "./customer-portal";

const empty: CustomerFormValues = { name: "", phone: "", address: "" };

/**
 * Add a customer by hand (name + phone, client 2026-12-12) or edit one that
 * was added by hand. Customers who joined through an online order keep the
 * details from their own account.
 */
export function CustomerFormDialog({
  portal,
  open,
  onOpenChange,
  customerId,
  initial,
}: {
  portal: CustomerPortal;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The hand-added customer's id, when editing. */
  customerId?: number;
  initial?: CustomerFormValues;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CustomerFormValues>(empty);

  useEffect(() => {
    if (open) setForm(initial ?? empty);
  }, [open, initial]);

  const save = useMutation({
    mutationFn: (values: CustomerFormValues) =>
      customerId
        ? orpc.customerPage.update.call({
            id: customerId,
            name: values.name,
            phone: values.phone,
            address: values.address || undefined,
          })
        : CUSTOMER_PORTALS[portal].create(values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [CUSTOMER_QUERY_ROOT] });
      toast.success(customerId ? "Customer updated" : "Customer added");
      onOpenChange(false);
    },
    onError: (error: Error) =>
      toast.error(error.message || "The customer could not be saved"),
  });

  const set = (key: keyof CustomerFormValues, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  const valid = form.name.trim().length >= 2 && form.phone.trim().length >= 7;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid || save.isPending) return;
    save.mutate({
      name: form.name.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
    });
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{customerId ? "Edit Customer" : "Add New"}</DialogTitle>
        </DialogHeader>
        <form className="mt-2 grid min-w-0 gap-4" onSubmit={submit}>
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Name *" htmlFor="customer-name">
              <Input
                id="customer-name"
                onChange={(event) => set("name", event.target.value)}
                placeholder="e.g. Rahim Store"
                required
                value={form.name}
              />
            </Field>
            <Field label="Phone *" htmlFor="customer-phone">
              <Input
                id="customer-phone"
                inputMode="tel"
                onChange={(event) => set("phone", event.target.value)}
                placeholder="e.g. 01711-223344"
                required
                value={form.phone}
              />
            </Field>
            <Field label="Address" htmlFor="customer-address" wide>
              <Input
                id="customer-address"
                onChange={(event) => set("address", event.target.value)}
                placeholder="e.g. Mirpur, Dhaka"
                value={form.address}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={!valid || save.isPending} type="submit">
              Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  htmlFor,
  wide,
  children,
}: {
  label: string;
  htmlFor: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={
        wide ? "grid min-w-0 gap-1.5 sm:col-span-2" : "grid min-w-0 gap-1.5"
      }
    >
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
