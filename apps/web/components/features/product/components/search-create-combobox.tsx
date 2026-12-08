"use client";

import { ChevronsUpDown, Loader2, Plus } from "lucide-react";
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

export type SearchCreateOption = {
  id: number;
  name: string;
};

function normalize(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Pick from a list or type a new name: unless the name is already listed
 * (ignoring case and extra spaces), an "Add …" row creates it.
 *
 * `existing="hint"` (Product Name, client 2026-12-08): names that match
 * show as information only, so a product is never created twice; they
 * cannot be picked.
 */
export function SearchCreateCombobox({
  noun,
  options,
  selected,
  disabled,
  disabledLabel,
  creating = false,
  clearLabel,
  onSelect,
  onCreate,
  onClear,
  existing = "select",
  maxLength = 100,
  optionNote,
}: {
  noun: string;
  existing?: "select" | "hint";
  /** Longest name that can be typed (catalog name limits). */
  maxLength?: number;
  /** Hint mode: why a matching name can't be used, e.g. "In your store". */
  optionNote?: (option: SearchCreateOption) => string;
  options: SearchCreateOption[];
  selected?: SearchCreateOption;
  disabled: boolean;
  disabledLabel: string;
  creating?: boolean;
  /** Shown as the first row when something is selected and it can be unset. */
  clearLabel?: string;
  onSelect?: (id: number) => void;
  onCreate: (name: string) => boolean | Promise<boolean>;
  onClear?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const search = query.trim();
  const hintOnly = existing === "hint";
  const matches =
    hintOnly && !search
      ? []
      : options.filter((option) =>
          normalize(option.name).includes(normalize(search)),
        );
  const exactOption = options.find(
    (option) => normalize(option.name) === normalize(search),
  );
  const exactMatch = Boolean(exactOption);
  const canCreate =
    !creating &&
    search.length >= 2 &&
    search.length <= maxLength &&
    !exactMatch;

  const close = () => {
    setQuery("");
    setOpen(false);
  };

  const choose = (id: number) => {
    if (hintOnly || !onSelect) return;
    onSelect(id);
    close();
  };

  const create = async () => {
    if (!canCreate) return;
    const created = await onCreate(search);
    if (created) close();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={hintOnly ? `Enter a ${noun}` : `Select or add a ${noun}`}
          disabled={disabled}
          className="w-full justify-between font-normal"
        >
          <span
            className={selected ? "truncate" : "truncate text-muted-foreground"}
          >
            {selected?.name ??
              (disabled
                ? disabledLabel
                : hintOnly
                  ? `Enter ${noun}`
                  : `Search ${noun}`)}
          </span>
          {creating ? (
            <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
          ) : (
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] p-0"
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={hintOnly ? `Type a new ${noun}` : `Search or add a ${noun}`}
            value={query}
            onValueChange={setQuery}
            maxLength={maxLength}
          />
          <CommandList>
            <CommandEmpty>
              {search.length < 2
                ? `Type at least 2 characters to add a new ${noun}.`
                : `No ${noun} found.`}
            </CommandEmpty>
            {hintOnly && exactOption ? (
              <p className="px-3 py-2 text-xs text-destructive">
                &ldquo;{exactOption.name}&rdquo; already exists. Each {noun} must be
                unique.
              </p>
            ) : null}
            <CommandGroup>
              {selected && onClear && clearLabel && !search && (
                <CommandItem
                  value="clear-selection"
                  className="text-muted-foreground"
                  onSelect={() => {
                    onClear();
                    close();
                  }}
                >
                  {clearLabel}
                </CommandItem>
              )}
              {matches.map((option) =>
                hintOnly ? (
                  <CommandItem
                    key={option.id}
                    value={String(option.id)}
                    disabled
                    className="justify-between data-[disabled=true]:opacity-70"
                  >
                    <span className="truncate">{option.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {optionNote?.(option) ?? "Already exists"}
                    </span>
                  </CommandItem>
                ) : (
                  <CommandItem
                    key={option.id}
                    value={String(option.id)}
                    data-checked={option.id === selected?.id}
                    onSelect={() => choose(option.id)}
                  >
                    <span className="truncate">{option.name}</span>
                  </CommandItem>
                ),
              )}
              {canCreate && (
                <CommandItem
                  value={`create-${search}`}
                  onSelect={() => void create()}
                  className="text-primary"
                >
                  <Plus className="size-4" />
                  <span className="truncate">
                    Add &ldquo;{search}&rdquo; as a new {noun}
                  </span>
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
          {search ? (
            <p className="border-t px-3 py-1.5 text-right text-[11px] tabular-nums text-muted-foreground">
              {search.length}/{maxLength}
            </p>
          ) : null}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
