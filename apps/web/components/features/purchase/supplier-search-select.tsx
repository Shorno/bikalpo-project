"use client";

import { Check, ChevronsUpDown, Loader2, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type SupplierOption = {
  id: number;
  name: string;
  company: string | null;
};

const label = (supplier: SupplierOption) =>
  supplier.company ? `${supplier.name} - ${supplier.company}` : supplier.name;

/**
 * Payee picker for Add Stock (client, 2026-11-28): search the saved
 * suppliers, and when the name is not there, add it on the spot.
 */
export function SupplierSearchSelect({
  id,
  suppliers,
  value,
  onChange,
  onCreate,
}: {
  id?: string;
  suppliers: SupplierOption[];
  value: string;
  onChange: (supplierId: string) => void;
  /** Saves a new supplier and resolves with its id. */
  onCreate: (name: string) => Promise<number>;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const selected = suppliers.find((supplier) => String(supplier.id) === value);
  const typed = query.trim();
  const exact = suppliers.some(
    (supplier) => supplier.name.toLowerCase() === typed.toLowerCase(),
  );

  const create = async () => {
    if (!typed || creating) return;
    setCreating(true);
    try {
      const newId = await onCreate(typed);
      onChange(String(newId));
      setQuery("");
      setOpen(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {selected ? label(selected) : "Search or add supplier"}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
        <Command>
          <CommandInput
            placeholder="Search supplier..."
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>No supplier found.</CommandEmpty>
            <CommandGroup>
              {suppliers.map((supplier) => (
                <CommandItem
                  key={supplier.id}
                  value={`${label(supplier)} ${supplier.id}`}
                  onSelect={() => {
                    onChange(String(supplier.id));
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "size-4",
                      String(supplier.id) === value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  {label(supplier)}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {typed && !exact ? (
            <div className="border-t p-1">
              <button
                type="button"
                onClick={() => void create()}
                disabled={creating}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm text-primary hover:bg-muted disabled:opacity-60"
              >
                {creating ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                Add “{typed}” as a new supplier
              </button>
            </div>
          ) : null}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
