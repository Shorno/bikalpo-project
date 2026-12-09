"use client";

import { CLIENT_DOC_VARIANT_ATTRIBUTES } from "@bikalpo-project/db/inventory-rules";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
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
/** The name dialog: a new variant (id null) or a rename. */
type Naming = { id: number | null; name: string };

const OPTION_LIMIT = 30;

const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Variant attributes (the client's "VARIANT ATTRIBUTE" table): each
 * variant and its attributes, shown as chips. "+ Add" adds one attribute at
 * a time and × removes one; each change saves at once.
 */
export default function VariantAttributesPage() {
  const queryClient = useQueryClient();
  const listKey = orpc.variantAttribute.list.queryKey();
  const listQuery = useQuery(orpc.variantAttribute.list.queryOptions());
  const attributes = (listQuery.data ?? []) as Attribute[];
  const [naming, setNaming] = useState<Naming | null>(null);
  const [removing, setRemoving] = useState<Attribute | null>(null);
  const [addingTo, setAddingTo] = useState<number | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: listKey });

  // A variant's attribute list. The row changes at once; a failed save puts
  // the saved list back.
  const optionsMutation = useMutation({
    mutationFn: (next: Attribute) =>
      orpc.variantAttribute.update.call({
        id: next.id,
        name: next.name,
        options: next.options,
      }),
    onMutate: (next) => {
      queryClient.setQueryData(listKey, (current: Attribute[] | undefined) =>
        current?.map((row) => (row.id === next.id ? next : row)),
      );
    },
    onError: async (error) => {
      toast.error(error.message || "Could not save");
      await refresh();
    },
    onSettled: refresh,
  });

  const setOptions = (attribute: Attribute, options: string[]) =>
    optionsMutation.mutate({ ...attribute, options });

  const removeOption = (attribute: Attribute, option: string) => {
    setOptions(
      attribute,
      attribute.options.filter((item) => item !== option),
    );
    toast(`${option} removed from ${attribute.name}`, {
      action: {
        label: "Undo",
        onClick: () => setOptions(attribute, attribute.options),
      },
    });
  };

  const nameMutation = useMutation({
    mutationFn: (value: Naming) => {
      const name = value.name.trim();
      if (value.id) {
        const current = attributes.find((row) => row.id === value.id);
        return orpc.variantAttribute.update.call({
          id: value.id,
          name,
          options: current?.options ?? [],
        });
      }
      return orpc.variantAttribute.upsert.call({ name, options: [] });
    },
    onSuccess: async (saved, value) => {
      toast.success(value.id ? "Renamed" : `${saved.name} added`);
      setNaming(null);
      await refresh();
      // A new variant opens its "+ Add" straight away.
      if (!value.id) setAddingTo(saved.id);
    },
    onError: (error) => toast.error(error.message || "Could not save"),
  });

  const removeMutation = useMutation({
    mutationFn: (attribute: Attribute) =>
      orpc.variantAttribute.remove.call({ id: attribute.id }),
    onSuccess: async (_, attribute) => {
      toast.success(`${attribute.name} removed`);
      setRemoving(null);
      await refresh();
    },
    onError: (error) => toast.error(error.message || "Could not remove"),
  });

  // The client's list: variants it names that are missing here, or that are
  // missing some of its attributes.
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
    naming !== null &&
    attributes.some(
      (attribute) =>
        attribute.id !== naming.id && sameName(attribute.name, naming.name),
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
          <Button size="sm" onClick={() => setNaming({ id: null, name: "" })}>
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
                <th scope="col" className="w-28 px-3 py-2.5 font-medium sm:w-40">
                  Name
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Attributes
                </th>
                <th scope="col" className="w-10 px-2 py-2.5 sm:w-20">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {attributes.map((attribute) => (
                <tr key={attribute.id} className="border-t align-top">
                  <td className="px-3 py-3 font-medium">{attribute.name}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {attribute.options.map((option) => (
                        <span
                          key={option}
                          className="inline-flex h-7 items-center gap-0.5 rounded-md border bg-muted/40 pl-2 pr-0.5 text-xs"
                        >
                          {option}
                          <button
                            type="button"
                            aria-label={`Remove ${option} from ${attribute.name}`}
                            onClick={() => removeOption(attribute, option)}
                            className="grid size-6 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <X className="size-3" />
                          </button>
                        </span>
                      ))}
                      {addingTo === attribute.id ? (
                        <AddOption
                          attribute={attribute}
                          onAdd={(option) =>
                            setOptions(attribute, [
                              ...attribute.options,
                              option,
                            ])
                          }
                          onClose={() => setAddingTo(null)}
                        />
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          aria-label={`Add an attribute to ${attribute.name}`}
                          onClick={() => setAddingTo(attribute.id)}
                        >
                          <Plus className="size-3" />
                          Add
                        </Button>
                      )}
                    </div>
                  </td>
                  <td className="px-1 py-1.5 sm:px-2">
                    <div className="flex flex-col items-end sm:flex-row sm:justify-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={`Rename ${attribute.name}`}
                        onClick={() =>
                          setNaming({ id: attribute.id, name: attribute.name })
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
        open={naming !== null}
        onOpenChange={(open) => !open && setNaming(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {naming?.id ? "Rename variant" : "Add variant"}
            </DialogTitle>
            <DialogDescription>
              {naming?.id
                ? "Products already saved keep the old name."
                : "Then add its attributes with + Add."}
            </DialogDescription>
          </DialogHeader>
          {naming && (
            <form
              id="variant-name-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!naming.name.trim() || nameTaken) return;
                nameMutation.mutate(naming);
              }}
            >
              <Field>
                <FieldLabel htmlFor="variant-name">Name</FieldLabel>
                <Input
                  id="variant-name"
                  value={naming.name}
                  maxLength={50}
                  placeholder="Size (Fashion)"
                  aria-invalid={nameTaken || undefined}
                  onChange={(event) =>
                    setNaming({ ...naming, name: event.target.value })
                  }
                />
                {nameTaken && (
                  <FieldDescription className="text-destructive">
                    This name is already used.
                  </FieldDescription>
                )}
              </Field>
            </form>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNaming(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="variant-name-form"
              disabled={
                !naming?.name.trim() || nameTaken || nameMutation.isPending
              }
            >
              {nameMutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              {naming?.id ? "Save" : "Add"}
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

/**
 * "+ Add" opened: type one attribute and press Enter. The box stays open
 * for the next one; Escape, or leaving it empty, closes it.
 */
function AddOption({
  attribute,
  onAdd,
  onClose,
}: {
  attribute: Attribute;
  onAdd: (option: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState("");
  const option = value.trim();
  const duplicate =
    option !== "" && attribute.options.some((saved) => sameName(saved, option));

  const add = () => {
    if (!option || duplicate) return;
    onAdd(option);
    setValue("");
  };

  return (
    <span className="inline-flex flex-col">
      <span className="inline-flex items-center gap-1">
        <Input
          // biome-ignore lint/a11y/noAutofocus: opened by the user's click on + Add.
          autoFocus
          aria-label={`New attribute for ${attribute.name}`}
          aria-invalid={duplicate || undefined}
          value={value}
          maxLength={OPTION_LIMIT}
          placeholder="Type, press Enter"
          className="h-7 w-36 px-2 text-xs"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            } else if (event.key === "Escape") {
              onClose();
            }
          }}
          onBlur={() => {
            if (!option) onClose();
          }}
        />
        <Button
          type="button"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={!option || duplicate}
          // Keeps focus in the box so a click adds instead of closing it.
          onMouseDown={(event) => event.preventDefault()}
          onClick={add}
        >
          Add
        </Button>
      </span>
      {duplicate && (
        <span className="mt-1 text-[11px] text-destructive">
          Already added
        </span>
      )}
    </span>
  );
}
