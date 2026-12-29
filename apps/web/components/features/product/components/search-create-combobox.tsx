"use client";

import {
  type BrandInName,
  brandInNameMessage,
  findBrandInName,
} from "@bikalpo-project/db/brand-in-name";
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
 * `existing="reuse"` (Product Name): a name is saved once and used by every
 * brand, so picking one that exists adds a brand to it instead of creating
 * the product twice (user 2026-12-29). With `brandNames`, a new name with a
 * brand in it is asked about first: the brand has its own step.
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
  optionDisabled,
  brandNames,
}: {
  noun: string;
  existing?: "select" | "reuse";
  /** Longest name that can be typed (catalog name limits). */
  maxLength?: number;
  /** Reuse mode: what picking a matching name does. */
  optionNote?: (option: SearchCreateOption) => string;
  /** Reuse mode: a name that can't take a brand now, e.g. turned off. */
  optionDisabled?: (option: SearchCreateOption) => boolean;
  /** Brands to look for in a new name. */
  brandNames?: readonly string[];
  options: SearchCreateOption[];
  selected?: SearchCreateOption;
  disabled: boolean;
  disabledLabel: string;
  creating?: boolean;
  /** Shown as the first row when something is selected and it can be unset. */
  clearLabel?: string;
  onSelect?: (id: number) => void;
  onCreate: (
    name: string,
    options?: { keepBrandInName: boolean },
  ) => boolean | Promise<boolean>;
  onClear?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // A new name with a brand in it, waiting for the person's answer.
  const [brandFound, setBrandFound] = useState<BrandInName | null>(null);
  const search = query.trim();
  const reuse = existing === "reuse";
  const matches =
    reuse && !search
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
    setBrandFound(null);
    setOpen(false);
  };

  const choose = (id: number) => {
    if (!onSelect) return;
    onSelect(id);
    close();
  };

  const create = async () => {
    if (!canCreate) return;
    const found = brandNames ? findBrandInName(search, brandNames) : null;
    if (found) {
      setBrandFound(found);
      return;
    }
    const created = await onCreate(search);
    if (created) close();
  };

  /** The name without the brand: pick it when it exists, else create it. */
  const takeNameWithoutBrand = async (name: string) => {
    const option = options.find(
      (row) => normalize(row.name) === normalize(name),
    );
    if (option) {
      if (optionDisabled?.(option)) {
        setQuery(name);
        setBrandFound(null);
        return;
      }
      choose(option.id);
      return;
    }
    if (await onCreate(name)) close();
  };

  const keepName = async () => {
    if (await onCreate(search, { keepBrandInName: true })) close();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setQuery("");
          setBrandFound(null);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={reuse ? `Enter a ${noun}` : `Select or add a ${noun}`}
          disabled={disabled}
          className="w-full justify-between font-normal"
        >
          <span
            className={selected ? "truncate" : "truncate text-muted-foreground"}
          >
            {selected?.name ??
              (disabled
                ? disabledLabel
                : reuse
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
            placeholder={reuse ? `Type a ${noun}` : `Search or add a ${noun}`}
            value={query}
            onValueChange={(value) => {
              setQuery(value);
              setBrandFound(null);
            }}
            maxLength={maxLength}
          />
          {brandFound ? (
            <div className="space-y-3 p-3" role="alert">
              <p className="text-sm">{brandInNameMessage(brandFound)}</p>
              <div className="flex flex-col gap-2">
                {brandFound.rest.length >= 2 ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={creating}
                    onClick={() => void takeNameWithoutBrand(brandFound.rest)}
                  >
                    <span className="truncate">
                      Use &ldquo;{brandFound.rest}&rdquo;
                    </span>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={creating}
                  onClick={() => void keepName()}
                >
                  <span className="truncate">Keep &ldquo;{search}&rdquo;</span>
                </Button>
              </div>
            </div>
          ) : (
            <CommandList>
              <CommandEmpty>
                {search.length < 2
                  ? `Type at least 2 characters to add a new ${noun}.`
                  : `No ${noun} found.`}
              </CommandEmpty>
              {reuse && exactOption && !optionDisabled?.(exactOption) ? (
                <p className="px-3 py-2 text-xs text-muted-foreground">
                  &ldquo;{exactOption.name}&rdquo; already exists. Choose it to
                  add your brand.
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
                  reuse ? (
                    <CommandItem
                      key={option.id}
                      value={String(option.id)}
                      disabled={optionDisabled?.(option)}
                      onSelect={() => choose(option.id)}
                      className="justify-between data-[disabled=true]:opacity-70"
                    >
                      <span className="truncate">{option.name}</span>
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                        {optionNote?.(option) ?? "Add your brand"}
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
          )}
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
