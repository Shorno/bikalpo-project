"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronsUpDownIcon } from "lucide-react";
import { type ComponentProps, useState } from "react";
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
import { orpc } from "@/utils/orpc";

export type MoneyMethod = "bank" | "cash" | "mobile_banking";

export const MONEY_METHODS: { label: string; value: MoneyMethod }[] = [
  { label: "Cash", value: "cash" },
  { label: "Bank", value: "bank" },
  { label: "Mobile Banking", value: "mobile_banking" },
];

const TEXT: Record<
  MoneyMethod | "any",
  { all: string; choose: string; search: string }
> = {
  any: {
    all: "All accounts",
    choose: "Choose account",
    search: "Search account",
  },
  bank: {
    all: "All banks",
    choose: "Choose bank",
    search: "Search bank",
  },
  cash: {
    all: "Cash accounts",
    choose: "Choose account",
    search: "Search cash account",
  },
  mobile_banking: {
    all: "All mobile banking",
    choose: "Choose account",
    search: "Search mobile account",
  },
};

export type PaymentAccountOption = {
  balance?: number;
  id: string;
  isDefault: boolean;
  /** Money recorded before a bank was chosen, still on the banks' total. */
  isParent?: boolean;
  /** It has money or a number, so the business uses it. */
  isUsed: boolean;
  name: string;
};

/**
 * The account to start with: Cash on Hand, or the only bank or mobile account
 * in use. With several, or none, it has to be chosen.
 */
export function startingAccountId(
  accounts: PaymentAccountOption[],
  method: MoneyMethod,
) {
  if (method === "cash") {
    return (accounts.find((row) => row.isDefault) ?? accounts[0])?.id ?? "";
  }
  const used = accounts.filter((row) => row.isUsed && !row.isParent);
  return used.length === 1 ? (used[0]?.id ?? "") : "";
}

const taka = (value: number) =>
  `৳ ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/**
 * Which cash, bank or mobile account the money is in (client's Finance.pdf
 * part 6): the accounts in use first, then the rest of the list, searchable.
 */
export function PaymentAccountPicker({
  accounts,
  className,
  loading,
  method,
  onChange,
  value,
  ...button
}: {
  accounts: PaymentAccountOption[];
  loading?: boolean;
  /** "any" when cash, banks and mobile accounts are in one list. */
  method: MoneyMethod | "any";
  onChange: (id: string) => void;
  value: string;
} & Omit<ComponentProps<typeof Button>, "children" | "onChange" | "value">) {
  const [open, setOpen] = useState(false);
  const text = TEXT[method];
  const chosen = accounts.find((row) => row.id === value);
  const used = accounts.filter((row) => row.isUsed);
  const rest = accounts.filter((row) => !row.isUsed);

  const item = (row: PaymentAccountOption) => (
    <CommandItem
      className="max-md:py-2.5"
      data-checked={row.id === value}
      key={row.id}
      keywords={[row.name]}
      onSelect={() => {
        onChange(row.id);
        setOpen(false);
      }}
      value={row.id}
    >
      <span className="grid min-w-0 flex-1">
        <span className="truncate">{row.name}</span>
        {row.isParent ? (
          <span className="text-muted-foreground text-xs">
            No account chosen yet
          </span>
        ) : null}
      </span>
      {row.balance ? (
        <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
          {taka(row.balance)}
        </span>
      ) : null}
    </CommandItem>
  );

  return (
    <Popover modal onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          {...button}
          aria-expanded={open}
          className={cn(
            "w-full min-w-0 justify-between font-normal",
            className,
          )}
          disabled={button.disabled || accounts.length === 0}
          role="combobox"
          type="button"
          variant="outline"
        >
          <span className={cn("truncate", !chosen && "text-muted-foreground")}>
            {chosen?.name ?? (loading ? "Loading accounts…" : text.choose)}
          </span>
          <ChevronsUpDownIcon className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
      >
        <Command
          filter={(_id, search, keywords) =>
            keywords?.[0]?.toLowerCase().includes(search.trim().toLowerCase())
              ? 1
              : 0
          }
        >
          {accounts.length > 6 ? (
            <CommandInput placeholder={text.search} />
          ) : null}
          <CommandList>
            <CommandEmpty>No account with this name.</CommandEmpty>
            {used.length > 0 && rest.length > 0 ? (
              <CommandGroup heading="In use">{used.map(item)}</CommandGroup>
            ) : null}
            <CommandGroup heading={text.all}>
              {(used.length > 0 && rest.length > 0 ? rest : accounts).map(item)}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** The accounts of a method to pay from, and the one picked for it. */
export function usePayingAccount(method: MoneyMethod) {
  const query = useQuery(
    orpc.finance.getPaymentAccounts.queryOptions({ input: {} }),
  );
  const [chosenId, setChosenId] = useState("");
  const accounts = (query.data?.paymentAccounts ?? []).filter(
    (account) => account.type === method,
  );
  const isListed = accounts.some((account) => account.id === chosenId);

  return {
    accounts,
    loading: query.isPending,
    onChange: setChosenId,
    value: isListed ? chosenId : startingAccountId(accounts, method),
  };
}
