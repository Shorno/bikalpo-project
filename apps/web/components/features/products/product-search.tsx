"use client";

import { Search, X } from "lucide-react";
import { parseAsString, useQueryStates } from "nuqs";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL_CATEGORIES = "all";

interface ProductSearchProps {
  /** Shows a Category dropdown beside the search box. */
  categories?: { slug: string; name: string }[];
}

export function ProductSearch({ categories = [] }: ProductSearchProps) {
  const [{ search, category }, setQuery] = useQueryStates(
    {
      search: parseAsString.withDefault(""),
      category: parseAsString,
      subcategory: parseAsString,
      page: parseAsString,
    },
    { shallow: false },
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const typedSearch = () => inputRef.current?.value.trim() || null;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setQuery({ search: typedSearch(), page: null });
  };

  const handleCategoryChange = (value: string) => {
    setQuery({
      category: value === ALL_CATEGORIES ? null : value,
      subcategory: null,
      // Words typed but not searched yet count too.
      search: typedSearch(),
      page: null,
    });
  };

  const handleClear = () => {
    setQuery({ search: null, page: null });
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const hasCategories = categories.length > 0;

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div className="flex gap-2">
        {hasCategories && (
          <Select
            value={category ?? ALL_CATEGORIES}
            onValueChange={handleCategoryChange}
          >
            <SelectTrigger
              aria-label="Category"
              className="w-32 shrink-0 bg-white data-[size=default]:h-10 sm:w-44"
            >
              <SelectValue>
                {categories.find(({ slug }) => slug === category)?.name ??
                  "Category"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_CATEGORIES}>All categories</SelectItem>
              {categories.map(({ slug, name }) => (
                <SelectItem key={slug} value={slug}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="relative min-w-0 flex-1">
          <Search
            className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground ${hasCategories ? "max-sm:hidden" : ""}`}
          />
          <Input
            // Another search on the site can change the words from outside.
            key={search}
            ref={inputRef}
            name="search"
            type="text"
            placeholder="Search products"
            defaultValue={search}
            className={`h-10 bg-white pl-9 ${hasCategories ? "max-sm:pl-3" : ""} ${search ? "pr-9" : ""}`}
          />
          {search && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <Button
          type="submit"
          className={`h-10 shrink-0 ${hasCategories ? "max-sm:w-10 max-sm:px-0" : ""}`}
        >
          {hasCategories && (
            <Search className="size-4 sm:hidden" aria-hidden="true" />
          )}
          <span className={hasCategories ? "max-sm:sr-only" : undefined}>
            Search
          </span>
        </Button>
      </div>
    </form>
  );
}
