"use client";

import { EyeIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type {
  FinanceCategory,
  ListedAccount,
} from "@/components/dashboard/finance/chart-of-accounts-data";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

type CategoriesTableProps = {
  accounts: ListedAccount[];
  categories: FinanceCategory[];
  /** Search results are never folded away under their parent. */
  isSearching: boolean;
};

/** With more accounts than this under a parent, the empty ones are folded. */
const SHOWN_UNDER_PARENT = 5;

const taka = (value: number) =>
  `${value < 0 ? "-" : ""}৳ ${Math.abs(value).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const TYPE_LABELS: Record<ListedAccount["accountType"], string> = {
  ASSET: "Asset",
  COGS: "COGS",
  EQUITY: "Equity",
  EXPENSE: "Expense",
  INCOME: "Income",
  LIABILITY: "Liability",
};

export function CategoriesTable({
  accounts,
  categories,
  isSearching,
}: CategoriesTableProps) {
  const isMobile = useIsMobile();
  const [openParents, setOpenParents] = useState<string[]>([]);
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );
  const listedIds = new Set(accounts.map((account) => account.id));
  const childrenOf = (id: string) =>
    accounts.filter((account) => account.parentAccountId === id);
  // Every account, with the ones under a parent right after it.
  const parents = accounts.filter(
    (account) => !listedIds.has(account.parentAccountId),
  );

  const row = (account: ListedAccount) => {
    const category = categoryById.get(account.categoryId)?.name ?? "—";
    const type = TYPE_LABELS[account.accountType];
    const isChild = listedIds.has(account.parentAccountId);

    return (
      <TableRow key={account.id}>
        <TableCell
          className={cn(
            "whitespace-normal font-medium",
            isChild && "pl-4! sm:pl-8!",
          )}
        >
          {account.name}
          {/* On a phone one value per column; View shows the balance. */}
          {!isMobile && (account.amount !== 0 || account.isMoneyParent) ? (
            <span className="block font-normal text-muted-foreground text-xs tabular-nums">
              {taka(account.amount)}
            </span>
          ) : null}
        </TableCell>
        <TableCell>{type}</TableCell>
        <TableCell className="whitespace-normal">{category}</TableCell>
        <TableCell className="text-right">
          <Button
            asChild
            className={isMobile ? "size-7" : "h-8 gap-1.5 px-2 text-primary"}
            size={isMobile ? "icon" : "sm"}
            variant={isMobile ? "outline" : "ghost"}
          >
            <Link
              aria-label={`View ${account.name}`}
              href={`/dashboard/finance/ledger?accountId=${account.id}`}
            >
              <EyeIcon className={isMobile ? "size-3.5" : "size-4"} />
              {isMobile ? null : "View"}
            </Link>
          </Button>
        </TableCell>
      </TableRow>
    );
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <Table className="table-fixed text-xs sm:table-auto sm:text-sm [&_td]:px-1.5 sm:[&_td]:px-3 [&_th]:px-1.5 sm:[&_th]:px-3">
        <colgroup>
          <col className="w-[39%] sm:w-auto" />
          <col className="w-[18%] sm:w-auto" />
          <col className="w-[31%] sm:w-auto" />
          <col className="w-[12%] sm:w-auto" />
        </colgroup>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead>Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">
              {isMobile ? <span className="sr-only">Action</span> : "Action"}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {accounts.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={4}
                className="h-28 text-center text-muted-foreground"
              >
                No accounts match the current filters.
              </TableCell>
            </TableRow>
          )}

          {parents.flatMap((account) => {
            const children = childrenOf(account.id);
            const canFold =
              !isSearching && children.length > SHOWN_UNDER_PARENT;
            const isOpen = openParents.includes(account.id);
            const shown =
              canFold && !isOpen
                ? children.filter((child) => child.amount !== 0)
                : children;

            return [
              row(account),
              ...shown.map(row),
              canFold ? (
                <TableRow key={`${account.id}-fold`}>
                  <TableCell className="py-1 pl-4" colSpan={4}>
                    <Button
                      aria-expanded={isOpen}
                      onClick={() =>
                        setOpenParents((current) =>
                          isOpen
                            ? current.filter((id) => id !== account.id)
                            : [...current, account.id],
                        )
                      }
                      size="sm"
                      type="button"
                      variant="link"
                    >
                      {isOpen
                        ? "Show only accounts with money"
                        : `Show all ${children.length} under ${account.name}`}
                    </Button>
                  </TableCell>
                </TableRow>
              ) : null,
            ];
          })}
        </TableBody>
      </Table>
    </div>
  );
}
