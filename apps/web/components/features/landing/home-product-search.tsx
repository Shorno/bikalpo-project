"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const ALL_CATEGORIES = "all";

/** The search on the home page banner and behind the phone's +. */
export function HomeProductSearch({
  categories,
  onSearch,
  className,
}: {
  categories: { slug: string; name: string }[];
  onSearch?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [category, setCategory] = useState(ALL_CATEGORIES);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const words = new FormData(event.currentTarget).get("search");
    const query = new URLSearchParams();
    if (typeof words === "string" && words.trim()) {
      query.set("search", words.trim());
    }
    if (category !== ALL_CATEGORIES) query.set("category", category);
    onSearch?.();
    router.push(query.size ? `/products?${query}` : "/products");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "grid grid-cols-2 gap-2 rounded-xl border border-border bg-card p-2 shadow-lg sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_auto] sm:p-2.5",
        className,
      )}
    >
      <Input
        name="search"
        aria-label="Product name"
        placeholder="Product name"
        maxLength={100}
        className="h-11 bg-background"
      />
      <Select value={category} onValueChange={setCategory}>
        <SelectTrigger
          aria-label="Category"
          className="w-full bg-background data-[size=default]:h-11"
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
      <Button type="submit" className="col-span-2 h-11 sm:col-span-1 sm:px-5">
        <Search className="size-4" aria-hidden="true" />
        Search
      </Button>
    </form>
  );
}
