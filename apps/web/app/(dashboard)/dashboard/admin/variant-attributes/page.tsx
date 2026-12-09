"use client";

import { CLIENT_DOC_VARIANT_ATTRIBUTES } from "@bikalpo-project/db/inventory-rules";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ADMIN_BASE } from "@/lib/routes";
import { orpc } from "@/utils/orpc";

type Attribute = { id: number; name: string; options: string[] };
type Editing = { id: number | null; name: string; options: string };

const splitOptions = (text: string) =>
  text
    .split(",")
    .map((option) => option.trim())
    .filter(Boolean);

const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Variant attributes (the client's "VARIANT ATTRIBUTE" table): each
 * attribute and its options. Inventory Rules picks which ones a type uses.
 */
export default function VariantAttributesPage() {
  const queryClient = useQueryClient();
  const listQuery = useQuery(orpc.variantAttribute.list.queryOptions());
  const attributes = (listQuery.data ?? []) as Attribute[];
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<Attribute | null>(null);

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: orpc.variantAttribute.list.queryKey(),
    });

  const saveMutation = useMutation({
    mutationFn: (value: Editing) => {
      const options = splitOptions(value.options);
      return value.id
        ? orpc.variantAttribute.update.call({
            id: value.id,
            name: value.name.trim(),
            options,
          })
        : orpc.variantAttribute.upsert.call({
            name: value.name.trim(),
            options,
          });
    },
    onSuccess: async (saved) => {
      toast.success(`${saved.name} saved`);
      setEditing(null);
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not save"),
  });

  const removeMutation = useMutation({
    mutationFn: (attribute: Attribute) =>
      orpc.variantAttribute.remove.call({ id: attribute.id }),
    onSuccess: async () => {
      toast.success(`${removing?.name ?? "Attribute"} removed`);
      setRemoving(null);
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not remove"),
  });

  // The client's list: attributes it names that are missing here, or that
  // are missing some of its examples.
  const missingFromDoc = CLIENT_DOC_VARIANT_ATTRIBUTES.filter((entry) => {
    const found = attributes.find((attribute) =>
      sameName(attribute.name, entry.name),
    );
    return (
      !found ||
      entry.options.some(
        (option) => !found.options.some((saved) => sameName(saved, option)),
      )
    );
  });
  const docMutation = useMutation({
    mutationFn: async () => {
      for (const entry of missingFromDoc) {
        await orpc.variantAttribute.upsert.call(entry);
      }
    },
    onSuccess: async () => {
      toast.success("The client's list is added");
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not add the list"),
  });

  const nameTaken =
    editing !== null &&
    attributes.some(
      (attribute) =>
        attribute.id !== editing.id && sameName(attribute.name, editing.name),
    );

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href={`${ADMIN_BASE}/product-rule-settings`}
            className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3" />
            Inventory Rules
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">
            Variant Attributes
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Each variant and its attributes. Inventory Rules picks the variants
            a product type uses.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!listQuery.isLoading && missingFromDoc.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              disabled={docMutation.isPending}
              onClick={() => docMutation.mutate()}
            >
              {docMutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Add the client&apos;s list ({missingFromDoc.length})
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => setEditing({ id: null, name: "", options: "" })}
          >
            <Plus className="size-4" />
            Add variant
          </Button>
        </div>
      </div>

      {listQuery.isLoading ? (
        <Skeleton className="h-80 w-full rounded-lg" />
      ) : listQuery.isError ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          The attributes could not be loaded.
        </p>
      ) : attributes.length === 0 ? (
        <p className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
          No variants yet.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/50 text-left">
                <th scope="col" className="w-40 px-3 py-2.5 font-medium">
                  Name
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Attributes
                </th>
                <th scope="col" className="w-20 px-3 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {attributes.map((attribute) => (
                <tr key={attribute.id} className="border-t align-top">
                  <td className="px-3 py-2.5 font-medium">{attribute.name}</td>
                  <td className="px-3 py-2.5">
                    {attribute.options.length > 0 ? (
                      <span className="text-muted-foreground">
                        {attribute.options.join(", ")}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        No attributes
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="flex justify-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={`Edit ${attribute.name}`}
                        onClick={() =>
                          setEditing({
                            id: attribute.id,
                            name: attribute.name,
                            options: attribute.options.join(", "),
                          })
                        }
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        aria-label={`Remove ${attribute.name}`}
                        onClick={() => setRemoving(attribute)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? "Edit variant" : "Add variant"}
            </DialogTitle>
            <DialogDescription>
              For example Type with New, Exchange, Refill.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <form
              id="variant-attribute-form"
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!editing.name.trim() || nameTaken) return;
                saveMutation.mutate(editing);
              }}
            >
              <Field>
                <FieldLabel htmlFor="attribute-name">Name</FieldLabel>
                <Input
                  id="attribute-name"
                  value={editing.name}
                  maxLength={50}
                  placeholder="Size (Fashion)"
                  aria-invalid={nameTaken || undefined}
                  onChange={(event) =>
                    setEditing({ ...editing, name: event.target.value })
                  }
                />
                {nameTaken && (
                  <FieldDescription className="text-destructive">
                    This name is already used.
                  </FieldDescription>
                )}
              </Field>
              <Field>
                <FieldLabel htmlFor="attribute-options">Attributes</FieldLabel>
                <Input
                  id="attribute-options"
                  value={editing.options}
                  placeholder="S, M, L, XL"
                  onChange={(event) =>
                    setEditing({ ...editing, options: event.target.value })
                  }
                />
                <FieldDescription>Separate them with commas.</FieldDescription>
              </Field>
            </form>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="variant-attribute-form"
              disabled={
                !editing?.name.trim() || nameTaken || saveMutation.isPending
              }
            >
              {saveMutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove {removing?.name}?</DialogTitle>
            <DialogDescription>
              New products can&apos;t pick it. Products that already use it
              keep it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={removeMutation.isPending}
              onClick={() => removing && removeMutation.mutate(removing)}
            >
              {removeMutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
