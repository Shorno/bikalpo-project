"use client";

import { useState } from "react";
import { CategoriesAccountActions } from "@/components/dashboard/finance/categories-account-actions";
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
import { cn } from "@/lib/utils";

type CategoriesTableProps = {
  accounts: ListedAccount[];
  categories: FinanceCategory[];
  /** Search results are never folded away under their parent. */
  isSearching: boolean;
  onEditAccount: (account: ListedAccount) => void;
};

/** With more accounts than this under a parent, the empty ones are folded. */
const SHOWN_UNDER_PARENT = 5;

const taka = (value: number) =>
  `৳ ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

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
  onEditAccount,
}: CategoriesTableProps) {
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
          className={cn("whitespace-normal font-medium", isChild && "pl-7")}
        >
          {account.name}
          {account.amount !== 0 || account.isMoneyParent ? (
            <span className="block font-normal text-muted-foreground text-xs tabular-nums">
              {taka(account.amount)}
              {account.isMoneyParent && account.ownAmount !== 0
                ? ` · ${account.ownAmount === account.amount ? "" : `${taka(account.ownAmount)} with `}no account chosen yet`
                : null}
            </span>
          ) : null}
          <span className="block font-normal text-muted-foreground text-xs sm:hidden">
            {type} · {category}
          </span>
        </TableCell>
        <TableCell className="hidden sm:table-cell">{type}</TableCell>
        <TableCell className="hidden sm:table-cell">{category}</TableCell>
        <TableCell className="text-right">
          <CategoriesAccountActions account={account} onEdit={onEditAccount} />
        </TableCell>
      </TableRow>
    );
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead className="hidden sm:table-cell">Type</TableHead>
            <TableHead className="hidden sm:table-cell">Category</TableHead>
            <TableHead className="text-right">Action</TableHead>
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
