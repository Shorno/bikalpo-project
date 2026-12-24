"use client";

import { ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import type { ListedAccount } from "@/components/dashboard/finance/chart-of-accounts-data";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type CategoriesAccountActionsProps = {
  account: ListedAccount;
  onEdit: (account: ListedAccount) => void;
};

export function CategoriesAccountActions({
  account,
  onEdit,
}: CategoriesAccountActionsProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="ml-auto">
          Account History
          <ChevronDownIcon data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/finance/ledger?accountId=${account.id}`}>
            View history
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!account.edit.name}
          onSelect={() => onEdit(account)}
        >
          Edit account
        </DropdownMenuItem>
        {account.edit.name ? null : (
          <p className="px-2 py-1.5 text-muted-foreground text-xs">
            Can be edited when its balance is 0.
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
