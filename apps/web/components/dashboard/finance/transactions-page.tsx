"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  DownloadIcon,
  EditIcon,
  EyeIcon,
  Loader2Icon,
  PlusIcon,
  PrinterIcon,
  RefreshCcwIcon,
  SaveIcon,
  ScanLineIcon,
  SearchIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  LIST_PAGE_SIZE,
  ListFooter,
} from "@/components/features/lists/list-footer";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-mobile";
import { downloadCsv } from "@/lib/download-csv";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

type TransactionKind = "income" | "expense";
type TransactionFilter = "all" | TransactionKind;

type LedgerTransaction = {
  amount: string;
  balance: string;
  date: string;
  description: string;
  direction: "credit" | "debit";
  /** False for entries booked by a sale or purchase; those change there. */
  editable: boolean;
  /** Rows of one sale or payment that booked itself share this. */
  entryId: number | null;
  id: number;
  /** The payment account of an entry a sale or payment booked by itself. */
  moneyAccount: string | null;
  referenceId: number;
  referenceType: string;
  signedAmount: string;
  transactionType: string;
};

type LedgerAccount = {
  accountType: string;
  balance: string;
  category: string;
  id: string;
  name: string;
  openingBalance: string;
  transactions: LedgerTransaction[];
};

type LedgerReport = {
  accounts: LedgerAccount[];
};

type TransactionRecord = LedgerTransaction & {
  accountName: string;
  accountType: string;
  categoryName: string;
  displayDescription: string;
  displayType: string;
  kind: TransactionKind;
  /** The biggest line of a sale: which account its row is named after. */
  mainAmount?: number;
  movementNo: string;
  partyName: string;
  paymentAccount: string;
  referenceNo: string;
  /** What the list shows as Payment Account; none for a bill not paid yet. */
  shownAccount: string;
  title: string;
};

type TransactionDraft = {
  amount: string;
  date: string;
  description: string;
  movementNo: string;
  notes: string;
  partyName: string;
  referenceNo: string;
};

const FILTER_OPTIONS: Array<{ label: string; value: TransactionFilter }> = [
  { label: "All", value: "all" },
  { label: "Income", value: "income" },
  { label: "Expense", value: "expense" },
];

function dateValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

function firstDateOfYear(year: number) {
  return `${year}-01-01`;
}

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  const parsed = Number.parseFloat(value ?? "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

function money(value: number | string | null | undefined) {
  return `\u09F3${Math.abs(toNumber(value)).toLocaleString("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  })}`;
}

function formattedTransactionAmount(transaction: TransactionRecord) {
  const amount = money(transaction.amount);
  return transaction.kind === "expense" ? `(${amount})` : amount;
}

/** The phone's narrow amount column: whole taka, as in the other lists. */
function phoneAmount(transaction: TransactionRecord) {
  const amount = Math.abs(toNumber(transaction.amount)).toLocaleString(
    "en-IN",
    { maximumFractionDigits: 0 },
  );
  return transaction.kind === "expense" ? `(${amount})` : amount;
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function descriptionValue(description: string, label: string) {
  const prefix = `${label.toLowerCase()}:`;
  const segment = description
    .split("|")
    .map((part) => part.trim())
    .find((part) => part.toLowerCase().startsWith(prefix));

  return segment?.slice(segment.indexOf(":") + 1).trim() ?? "";
}

function businessTransactionKind(
  transaction: LedgerTransaction,
  account: LedgerAccount,
): TransactionKind | null {
  const segments = transaction.description
    .split("|")
    .map((part) => part.trim().toLowerCase());
  const accountType = account.accountType.toLowerCase();
  const isCostOfSales =
    transaction.transactionType === "Cost of Sales" ||
    segments.some((segment) => segment === "cogs");

  if (accountType === "income" && transaction.direction === "credit") {
    return "income";
  }

  // Goods that came back take their amount off the sales.
  if (
    transaction.transactionType === "Sale Return" &&
    accountType === "income"
  ) {
    return "expense";
  }

  // A discount comes off its sale, see flattenTransactions.
  if (accountType === "income" && transaction.entryId !== null) {
    return "income";
  }

  if (
    (accountType === "expense" || accountType === "cogs") &&
    transaction.direction === "debit"
  ) {
    return "expense";
  }

  // Money that came back into an expense account, e.g. extra cash at Close Day.
  if (accountType === "expense" && transaction.direction === "credit") {
    return "income";
  }

  // A paid bill for an asset, e.g. furniture, is money out too. The same entry
  // is also in the payment account, so only the bill's own account counts.
  if (
    transaction.transactionType === "Bill Paid" &&
    descriptionValue(transaction.description, "Account").toLowerCase() ===
      account.name.trim().toLowerCase()
  ) {
    return "expense";
  }

  if (
    !isCostOfSales &&
    (transaction.transactionType === "Sale Invoice" ||
      segments.some(
        (segment) =>
          segment === "product sale" || segment === "product sale due",
      ))
  ) {
    return "income";
  }

  if (
    transaction.transactionType === "Expense Payment" ||
    segments.some((segment) => segment.startsWith("expense:"))
  ) {
    return "expense";
  }

  return null;
}

function expenseCategory(
  transaction: LedgerTransaction,
  account: LedgerAccount,
) {
  if (transaction.transactionType === "Sale Return") return "Sale Return";

  if (["expense", "cogs"].includes(account.accountType.toLowerCase())) {
    return account.name;
  }

  const expenseValue = descriptionValue(transaction.description, "Expense");
  const categoryMatch = expenseValue.match(/\(([^()]*)\)\s*$/);

  return categoryMatch?.[1]?.trim() || account.category || "Other";
}

function incomeType(transaction: LedgerTransaction, account: LedgerAccount) {
  if (account.accountType.toLowerCase() === "expense") return account.name;

  const source =
    `${transaction.transactionType} ${transaction.description}`.toLowerCase();

  if (
    transaction.transactionType === "Sale Invoice" ||
    source.includes("product sale")
  ) {
    return "Sale";
  }

  const searchable = `${account.name} ${account.category}`.toLowerCase();

  if (searchable.includes("sale")) {
    return "Sale";
  }

  if (
    searchable.includes("service") ||
    searchable.includes("delivery") ||
    searchable.includes("commission") ||
    searchable.includes("membership")
  ) {
    return "Service";
  }

  return "Other";
}

function expenseDescription(transaction: LedgerTransaction) {
  const value = descriptionValue(transaction.description, "Expense");
  return value.replace(/\s*\([^()]*\)\s*$/, "").trim();
}

const POS_SALE = /^(?:warehouse )?pos sale\s+/i;

function transactionRecord(
  transaction: LedgerTransaction,
  account: LedgerAccount,
  kind: TransactionKind,
): TransactionRecord {
  const categoryName =
    kind === "expense"
      ? expenseCategory(transaction, account)
      : incomeType(transaction, account);
  const movementNo =
    descriptionValue(transaction.description, "Money In No") ||
    descriptionValue(transaction.description, "Money Out No") ||
    descriptionValue(transaction.description, "Sale") ||
    descriptionValue(transaction.description, "Sale return") ||
    descriptionValue(transaction.description, "Bill") ||
    descriptionValue(transaction.description, "Advance") ||
    transaction.description.split("|")[0]?.replace(POS_SALE, "").trim() ||
    `${transaction.referenceType.toUpperCase()}-${transaction.referenceId}`;
  const lineDescription = descriptionValue(
    transaction.description,
    "Description",
  );
  const accountDescription =
    descriptionValue(transaction.description, "Accounts") ||
    descriptionValue(transaction.description, "Account");

  const partyName =
    descriptionValue(transaction.description, "Customer") ||
    descriptionValue(transaction.description, "Payee") ||
    descriptionValue(transaction.description, "Supplier") ||
    descriptionValue(transaction.description, "Name");
  const namedAccount =
    descriptionValue(transaction.description, "Cash/Bank") ||
    descriptionValue(transaction.description, "Payment account") ||
    descriptionValue(transaction.description, "Deposit account");
  const displayDescription =
    lineDescription ||
    (kind === "expense" ? expenseDescription(transaction) : "") ||
    descriptionValue(transaction.description, "Items") ||
    accountDescription ||
    descriptionValue(transaction.description, "Customer") ||
    descriptionValue(transaction.description, "Name") ||
    transaction.transactionType;

  return {
    ...transaction,
    accountName: account.name,
    accountType: account.accountType,
    categoryName,
    displayDescription,
    displayType:
      kind === "income"
        ? `Income (${categoryName})`
        : `Expense (${categoryName})`,
    kind,
    movementNo,
    partyName,
    paymentAccount: namedAccount || account.name,
    referenceNo:
      descriptionValue(transaction.description, "Reference") || movementNo,
    shownAccount: transaction.moneyAccount || namedAccount || "—",
    title:
      partyName ||
      (POS_SALE.test(transaction.description)
        ? "POS sale"
        : displayDescription),
  };
}

function flattenTransactions(report: LedgerReport | undefined) {
  const grouped = new Map<string, TransactionRecord>();

  for (const account of report?.accounts ?? []) {
    for (const transaction of account.transactions) {
      const kind = businessTransactionKind(transaction, account);

      if (!kind) {
        continue;
      }

      const record = transactionRecord(transaction, account, kind);
      // A sale is one row: goods and delivery, less the discount.
      const isSaleLine =
        transaction.entryId !== null &&
        kind === "income" &&
        account.accountType.toLowerCase() === "income";
      const key = isSaleLine
        ? `entry:${transaction.entryId}`
        : `ledger:${transaction.id}`;
      const existing = grouped.get(key);
      const amount =
        toNumber(transaction.amount) *
        (isSaleLine && transaction.direction === "debit" ? -1 : 1);

      if (!existing) {
        grouped.set(key, {
          ...record,
          amount: String(amount),
          mainAmount: amount,
        });
      } else if (isSaleLine) {
        // The row keeps the account with the most money, the sale itself.
        const main = amount > toNumber(existing.mainAmount) ? record : existing;
        grouped.set(key, {
          ...main,
          amount: String(toNumber(existing.amount) + amount),
          mainAmount: Math.max(amount, toNumber(existing.mainAmount)),
        });
      }
    }
  }

  const records = Array.from(grouped.values(), (record) =>
    toNumber(record.amount) < 0
      ? // Only a discount or refund was booked: money off, not income.
        {
          ...record,
          amount: String(-toNumber(record.amount)),
          displayType: `Expense (${record.accountName})`,
          kind: "expense" as const,
        }
      : record,
  );

  return records.toSorted(
    (first, second) =>
      new Date(`${second.date}T12:00:00`).getTime() -
        new Date(`${first.date}T12:00:00`).getTime() || second.id - first.id,
  );
}

/** What the listed rows add up to; expenses are taken off. */
function netAmount(transactions: TransactionRecord[]) {
  return transactions.reduce(
    (sum, row) =>
      sum + (row.kind === "expense" ? -1 : 1) * Math.abs(toNumber(row.amount)),
    0,
  );
}

function exportTransactions(transactions: TransactionRecord[], period: string) {
  downloadCsv(`transactions-${period}.csv`, [
    ["ID", "Title/Name", "Type", "Date", "Payment Account", "Amount"],
    ...transactions.map((row) => [
      row.movementNo,
      row.title,
      row.displayType,
      row.date,
      row.shownAccount,
      netAmount([row]),
    ]),
    ["Total", "", "", "", "", netAmount(transactions)],
  ]);
}

/**
 * Finance > Transactions for the retailer and the wholesaler, laid out as in
 * the client's Finance.pdf part 2.
 */
export function TransactionsPage({
  daybookHref = "/dashboard/daybook",
}: {
  daybookHref?: string;
}) {
  const now = new Date();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [year, setYear] = useState(String(now.getFullYear()));
  const [startDate, setStartDate] = useState(
    firstDateOfYear(now.getFullYear()),
  );
  const [endDate, setEndDate] = useState(dateValue(now));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<TransactionFilter>("all");
  const [page, setPage] = useState(1);
  const [selectedTransaction, setSelectedTransaction] =
    useState<TransactionRecord | null>(null);
  const ledgerQuery = useQuery(
    orpc.finance.getGeneralLedger.queryOptions({
      input: {
        accountId: "all",
        endDate,
        includeZeroBalance: true,
        startDate,
      },
    }),
  );
  const transactions = useMemo(
    () => flattenTransactions(ledgerQuery.data as LedgerReport | undefined),
    [ledgerQuery.data],
  );
  const filteredTransactions = useMemo(() => {
    const query = search.trim().toLowerCase();

    return transactions.filter((transaction) => {
      if (filter !== "all" && transaction.kind !== filter) {
        return false;
      }

      if (!query) {
        return true;
      }

      return [
        transaction.movementNo,
        transaction.title,
        transaction.shownAccount,
        transaction.displayType,
        transaction.displayDescription,
        transaction.accountName,
        transaction.partyName,
        transaction.referenceNo,
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [filter, search, transactions]);

  const net = netAmount(filteredTransactions);

  const changeYear = (nextYear: string) => {
    setPage(1);
    setYear(nextYear);
    setStartDate(`${nextYear}-01-01`);
    setEndDate(`${nextYear}-12-31`);
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">Transactions</h1>
        <div className="flex gap-2">
          <Button
            aria-label="Add a transaction in the Daybook"
            asChild
            size="icon"
            title="Add a transaction in the Daybook"
          >
            <Link href={daybookHref}>
              <PlusIcon />
            </Link>
          </Button>
          <Button
            aria-label="Export"
            disabled={filteredTransactions.length === 0}
            onClick={() =>
              exportTransactions(
                filteredTransactions,
                `${startDate}-to-${endDate}`,
              )
            }
            size="icon"
            title="Export"
            type="button"
            variant="outline"
          >
            <DownloadIcon />
          </Button>
        </div>
      </header>

      <section className="rounded-lg border bg-card p-3 sm:p-4">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2 size-4 sm:left-2.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search transaction"
              className="h-9 pr-1 pl-7 text-[13px] sm:pl-8 sm:text-sm"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search transaction"
              ref={searchInputRef}
              value={search}
            />
          </div>
          <Button
            className="px-2.5 has-[>svg]:px-2.5 sm:has-[>svg]:px-3"
            onClick={() => searchInputRef.current?.focus()}
            type="button"
            variant="outline"
          >
            <ScanLineIcon className="hidden sm:block" />
            Scan
          </Button>
          <Button
            className="px-2.5 has-[>svg]:px-2.5 sm:has-[>svg]:px-3"
            disabled={ledgerQuery.isFetching}
            onClick={() => void ledgerQuery.refetch()}
            type="button"
          >
            <RefreshCcwIcon
              className={cn(ledgerQuery.isFetching && "animate-spin")}
            />
            Update
          </Button>
        </div>

        <div className="mt-3 grid grid-cols-[5.25rem_1fr_1fr] gap-2 sm:grid-cols-3 sm:gap-3">
          <Select onValueChange={changeYear} value={year}>
            <SelectTrigger
              aria-label="Year"
              className="w-full px-2.5 data-[size=default]:h-9 sm:px-3"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 1, 2, 3].map((offset) => {
                const option = String(now.getFullYear() - offset);
                return (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          <DateInput
            label="Start date"
            onChange={(next) => {
              setStartDate(next);
              setPage(1);
            }}
            value={startDate}
          />
          <DateInput
            label="End date"
            onChange={(next) => {
              setEndDate(next);
              setPage(1);
            }}
            value={endDate}
          />
        </div>

        <div className="mt-3 grid grid-cols-3 rounded-md border bg-muted/40 p-1">
          {FILTER_OPTIONS.map((option) => (
            <button
              aria-pressed={filter === option.value}
              className={cn(
                "h-8 rounded-sm border font-semibold text-sm transition-colors",
                filter === option.value
                  ? "border-primary bg-background text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
              key={option.value}
              onClick={() => {
                setFilter(option.value);
                setPage(1);
              }}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      <section
        aria-label="Totals"
        className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-lg border bg-card px-4 py-3 text-sm"
      >
        <p>
          <span className="text-muted-foreground">Transaction : </span>
          <span className="font-bold tabular-nums">
            {ledgerQuery.isLoading
              ? "…"
              : filteredTransactions.length.toLocaleString("en-US")}
          </span>
        </p>
        <p>
          <span className="text-muted-foreground">Amount : </span>
          <span className="font-bold tabular-nums">
            {ledgerQuery.isLoading
              ? "…"
              : net < 0
                ? `(${money(net)})`
                : money(net)}
          </span>
        </p>
      </section>

      <TransactionList
        isLoading={ledgerQuery.isLoading}
        onPageChange={setPage}
        onView={setSelectedTransaction}
        page={page}
        transactions={filteredTransactions}
      />

      {selectedTransaction ? (
        <TransactionDetailsDialog
          key={selectedTransaction.id}
          onClose={() => setSelectedTransaction(null)}
          onUpdated={() => void ledgerQuery.refetch()}
          transaction={selectedTransaction}
        />
      ) : null}
    </div>
  );
}

function DateInput({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  const isMobile = useIsMobile();
  return (
    <DatePicker
      className="min-w-0 px-2 text-xs *:[svg]:mr-0 sm:px-3 sm:text-sm"
      closeOnSelect
      displayFormat={isMobile ? "d MMM yy" : "d MMM yyyy"}
      fromYear={2020}
      label={label}
      onChange={(next) => next && onChange(next)}
      value={value}
    />
  );
}

/**
 * The client's six columns on a desktop. A phone has five, without Date
 * (Finance.pdf part 3); View shows it.
 */
function TransactionList({
  isLoading,
  onPageChange,
  onView,
  page,
  transactions,
}: {
  isLoading: boolean;
  onPageChange: (page: number) => void;
  onView: (transaction: TransactionRecord) => void;
  page: number;
  transactions: TransactionRecord[];
}) {
  const isMobile = useIsMobile();

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center rounded-lg border bg-card">
        <Loader2Icon className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="flex min-h-64 items-center justify-center rounded-lg border bg-card px-5 text-center text-muted-foreground text-sm">
        No transactions match the selected filters.
      </div>
    );
  }

  // On a phone, as in the other lists: one value per column, short IDs, whole
  // taka and an icon to open.
  const cell = "px-1 whitespace-normal sm:px-3";
  return (
    <section
      aria-label="Transactions"
      className="overflow-hidden rounded-lg border bg-card"
    >
      <Table className="table-fixed text-xs sm:text-sm">
        <colgroup>
          <col className="w-[30%] sm:w-[19%]" />
          <col className="w-[19%] sm:w-[22%]" />
          <col className="hidden sm:table-column sm:w-[13%]" />
          <col className="w-[21%] sm:w-[19%]" />
          <col className="w-[19%] sm:w-[17%]" />
          <col className="w-[11%] sm:w-[10%]" />
        </colgroup>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className={cell}>ID</TableHead>
            <TableHead className={cell}>
              {isMobile ? "Name" : "Title/Name"}
            </TableHead>
            <TableHead className={cn(cell, "hidden sm:table-cell")}>
              Date
            </TableHead>
            <TableHead className={cell}>Payment Account</TableHead>
            <TableHead className={cn(cell, "text-right")}>Amount</TableHead>
            <TableHead className={cn(cell, "text-right")}>
              {isMobile ? <span className="sr-only">Action</span> : "Action"}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {transactions
            .slice((page - 1) * LIST_PAGE_SIZE, page * LIST_PAGE_SIZE)
            .map((transaction) => (
              <TableRow
                className="cursor-pointer"
                key={transaction.id}
                onClick={() => onView(transaction)}
              >
                <TableCell
                  className={cn(
                    cell,
                    "truncate text-muted-foreground tabular-nums",
                  )}
                  title={transaction.movementNo}
                >
                  {isMobile
                    ? transaction.movementNo.replace(/^(INV|RET|EXP)-/, "")
                    : transaction.movementNo}
                </TableCell>
                <TableCell className={cn(cell, "wrap-break-word")}>
                  <span className="line-clamp-2 font-medium sm:line-clamp-none">
                    {transaction.title}
                  </span>
                  <span className="hidden text-muted-foreground text-xs sm:block">
                    {transaction.displayType}
                  </span>
                </TableCell>
                <TableCell
                  className={cn(cell, "hidden tabular-nums sm:table-cell")}
                >
                  {formatDate(transaction.date)}
                </TableCell>
                <TableCell className={cn(cell, "wrap-break-word")}>
                  <span className="line-clamp-2 sm:line-clamp-none">
                    {transaction.shownAccount}
                  </span>
                </TableCell>
                <TableCell
                  className={cn(
                    cell,
                    "whitespace-nowrap text-right font-semibold tabular-nums",
                  )}
                >
                  {isMobile
                    ? phoneAmount(transaction)
                    : formattedTransactionAmount(transaction)}
                </TableCell>
                <TableCell className={cn(cell, "text-right")}>
                  <Button
                    aria-label={`View ${transaction.movementNo}`}
                    className={
                      isMobile ? "size-7" : "h-8 gap-1.5 px-2 text-primary"
                    }
                    onClick={(event) => {
                      event.stopPropagation();
                      onView(transaction);
                    }}
                    size={isMobile ? "icon" : "sm"}
                    type="button"
                    variant={isMobile ? "outline" : "ghost"}
                  >
                    <EyeIcon className={isMobile ? "size-3.5" : "size-4"} />
                    {isMobile ? null : "View"}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
        </TableBody>
      </Table>
      <ListFooter
        noun="transaction"
        onPageChange={onPageChange}
        page={page}
        total={transactions.length}
      />
    </section>
  );
}

function TransactionDetailsDialog({
  onClose,
  onUpdated,
  transaction,
}: {
  onClose: () => void;
  onUpdated: () => void;
  transaction: TransactionRecord;
}) {
  const queryClient = useQueryClient();
  const [screen, setScreen] = useState<"details" | "edit">("details");
  const [currentTransaction, setCurrentTransaction] = useState(transaction);
  const [draft, setDraft] = useState<TransactionDraft>(() =>
    draftFromTransaction(transaction),
  );
  const closeAfterSaveRef = useRef(false);
  const updateMutation = useMutation({
    mutationFn: (input: {
      amount: number;
      description: string;
      id: number;
      transactionDate: string;
    }) => orpc.finance.updateLedgerTransaction.call(input),
    onError: (error: Error) => toast.error(error.message),
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({
        queryKey: orpc.finance.getGeneralLedger.key(),
      });
      onUpdated();
      toast.success("Transaction updated");

      if (closeAfterSaveRef.current) {
        onClose();
        return;
      }

      setCurrentTransaction((current) => ({
        ...current,
        amount: String(variables.amount),
        date: variables.transactionDate,
        description: variables.description,
        displayDescription: draft.description,
        movementNo: draft.movementNo,
        partyName: draft.partyName,
        referenceNo: draft.referenceNo,
      }));
      setScreen("details");
    },
  });

  const save = (shouldClose: boolean) => {
    const amount = toNumber(draft.amount);

    if (amount <= 0) {
      toast.error("Enter a transaction amount greater than 0");
      return;
    }

    if (!draft.date) {
      toast.error("Select a transaction date");
      return;
    }

    closeAfterSaveRef.current = shouldClose;
    updateMutation.mutate({
      amount,
      description: buildTransactionDescription(currentTransaction, draft),
      id: currentTransaction.id,
      transactionDate: draft.date,
    });
  };

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onClose();
        }
      }}
      open
    >
      <DialogContent
        className={cn(
          "gap-0 bg-white p-0",
          screen === "edit"
            ? "h-dvh max-h-dvh w-screen max-w-none grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-none sm:max-w-none"
            : "h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] overflow-y-auto sm:h-auto sm:max-h-[92vh] sm:max-w-4xl",
        )}
      >
        <DialogHeader className="border-b px-4 py-4 sm:px-6 sm:py-5">
          <DialogTitle className="text-xl font-bold text-slate-950">
            {screen === "edit"
              ? currentTransaction.kind === "income"
                ? "Edit Money In"
                : "Edit Money Out"
              : "Transaction Details"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            View or edit this transaction.
          </DialogDescription>
        </DialogHeader>

        {screen === "details" ? (
          <TransactionReadOnlyDetails
            onEdit={() => setScreen("edit")}
            transaction={currentTransaction}
          />
        ) : (
          <TransactionFullScreenEditor
            draft={draft}
            isSaving={updateMutation.isPending}
            onBack={() => {
              setDraft(draftFromTransaction(currentTransaction));
              setScreen("details");
            }}
            onChange={setDraft}
            onSave={save}
            transaction={currentTransaction}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function TransactionReadOnlyDetails({
  onEdit,
  transaction,
}: {
  onEdit: () => void;
  transaction: TransactionRecord;
}) {
  return (
    <main className="px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div>
          <div className="text-lg font-bold text-slate-950">
            {transaction.displayType}
          </div>
          <div className="mt-1 text-sm text-slate-500">
            {transaction.movementNo}
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <ReadOnlyValue label="Date" value={formatDate(transaction.date)} />
        <ReadOnlyValue label="Reference" value={transaction.referenceNo} />
        <ReadOnlyValue
          label="Amount"
          value={formattedTransactionAmount(transaction)}
        />
        <ReadOnlyValue
          label={transaction.kind === "income" ? "Received From" : "Paid To"}
          value={transaction.partyName || "Not specified"}
        />
        <ReadOnlyValue label="Account" value={transaction.accountName} />
        <ReadOnlyValue
          label="Payment Account"
          value={transaction.shownAccount}
        />
      </div>

      <div className="mt-4">
        <ReadOnlyValue
          label="Description"
          multiline
          value={transaction.displayDescription}
        />
      </div>

      {transaction.editable ? (
        <div className="mt-6 flex justify-end border-t pt-4">
          <Button onClick={onEdit} type="button">
            <EditIcon />
            Edit
          </Button>
        </div>
      ) : null}
    </main>
  );
}

function TransactionFullScreenEditor({
  draft,
  isSaving,
  onBack,
  onChange,
  onSave,
  transaction,
}: {
  draft: TransactionDraft;
  isSaving: boolean;
  onBack: () => void;
  onChange: (draft: TransactionDraft) => void;
  onSave: (closeAfterSave: boolean) => void;
  transaction: TransactionRecord;
}) {
  const title = transaction.kind === "income" ? "Money In" : "Money Out";
  const partyLabel =
    transaction.kind === "income" ? "Received From" : "Paid To";
  const accountLabel =
    transaction.kind === "income" ? "Deposit Account*" : "Payment Account*";

  const updateDraft = (key: keyof TransactionDraft, value: string) => {
    onChange({ ...draft, [key]: value });
  };

  return (
    <main className="min-h-0 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_170px]">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <EditorField
            label={partyLabel}
            onChange={(value) => updateDraft("partyName", value)}
            value={draft.partyName}
          />
          <EditorField
            label={`${title} No`}
            onChange={(value) => updateDraft("movementNo", value)}
            value={draft.movementNo}
          />
          <EditorField
            label={
              transaction.kind === "income" ? "Receive Date" : "Payment Date"
            }
            onChange={(value) => updateDraft("date", value)}
            type="date"
            value={draft.date}
          />
          <EditorField
            label="Reference No"
            onChange={(value) => updateDraft("referenceNo", value)}
            value={draft.referenceNo}
          />
          <div>
            <Label>Payment Method</Label>
            <Select disabled value={paymentMethod(transaction.paymentAccount)}>
              <SelectTrigger className="mt-2 h-10 w-full bg-slate-50">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="bank">Bank</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{accountLabel}</Label>
            <Input
              className="mt-2 h-10 bg-slate-50"
              readOnly
              value={transaction.paymentAccount}
            />
            <p className="mt-1 text-xs text-slate-500">
              Account changes require a reversing entry.
            </p>
          </div>
        </div>

        <div className="rounded-lg border bg-slate-50 px-4 py-3 text-right">
          <div className="text-xs font-semibold uppercase text-slate-500">
            Amount
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-950 tabular-nums">
            {money(draft.amount)}
          </div>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto rounded-lg border">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-[56px_minmax(220px,1fr)_minmax(280px,1.2fr)_minmax(160px,0.7fr)] border-b bg-slate-50 px-4 py-3 text-xs font-semibold uppercase text-slate-600">
            <span>#</span>
            <span>Account Name*</span>
            <span>Description</span>
            <span className="text-right">Amount</span>
          </div>
          <div className="grid grid-cols-[56px_minmax(220px,1fr)_minmax(280px,1.2fr)_minmax(160px,0.7fr)] items-center gap-2 px-4 py-3">
            <span className="text-slate-500">1</span>
            <Input
              className="h-10 bg-slate-50"
              readOnly
              value={transaction.accountName}
            />
            <Input
              className="h-10"
              onChange={(event) =>
                updateDraft("description", event.target.value)
              }
              value={draft.description}
            />
            <Input
              className="h-10 text-right tabular-nums"
              inputMode="decimal"
              min={0}
              onChange={(event) => updateDraft("amount", event.target.value)}
              type="number"
              value={draft.amount}
            />
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 border-t pt-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <Label htmlFor="transaction-notes">Notes</Label>
          <Textarea
            className="mt-2 min-h-28 resize-none"
            id="transaction-notes"
            onChange={(event) => updateDraft("notes", event.target.value)}
            placeholder={`Short note for this ${title.toLowerCase()}`}
            value={draft.notes}
          />
        </div>
        <div>
          <Label>Attachments</Label>
          <div className="mt-2 flex min-h-28 items-center justify-center rounded-lg border border-dashed bg-white px-4 text-center text-sm text-slate-500">
            No attachment
          </div>
        </div>
      </div>

      <div className="sticky bottom-(--phone-bar,0px) z-10 -mx-4 mt-6 flex flex-wrap justify-end gap-2 border-t bg-white px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <Button onClick={onBack} type="button" variant="ghost">
          <ArrowLeftIcon />
          Back to Details
        </Button>
        <Button type="button" variant="ghost">
          <PrinterIcon />
          Print
        </Button>
        <Button
          disabled={isSaving}
          onClick={() => onSave(false)}
          type="button"
          variant="outline"
        >
          <SaveIcon />
          Save
        </Button>
        <Button disabled={isSaving} onClick={() => onSave(true)} type="button">
          <SaveIcon />
          Save &amp; Close
        </Button>
      </div>
    </main>
  );
}

function EditorField({
  label,
  onChange,
  type = "text",
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  type?: string;
  value: string;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Input
        className="mt-2 h-10"
        onChange={(event) => onChange(event.target.value)}
        type={type}
        value={value}
      />
    </div>
  );
}

function ReadOnlyValue({
  label,
  multiline,
  value,
}: {
  label: string;
  multiline?: boolean;
  value: string;
}) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase text-slate-500">
        {label}
      </div>
      <div
        className={cn(
          "mt-2 rounded-lg border bg-slate-50 px-3 py-2.5 text-sm text-slate-900",
          multiline && "min-h-24 whitespace-pre-wrap",
        )}
      >
        {value}
      </div>
    </div>
  );
}

function draftFromTransaction(
  transaction: TransactionRecord,
): TransactionDraft {
  return {
    amount: String(toNumber(transaction.amount)),
    date: transaction.date,
    description: transaction.displayDescription,
    movementNo: transaction.movementNo,
    notes: descriptionValue(transaction.description, "Notes"),
    partyName: transaction.partyName,
    referenceNo: transaction.referenceNo,
  };
}

function buildTransactionDescription(
  transaction: TransactionRecord,
  draft: TransactionDraft,
) {
  const isBill = ["Bill Due", "Bill Paid"].includes(
    transaction.transactionType,
  );
  const movementLabel = isBill
    ? "Bill"
    : transaction.kind === "income"
      ? "Money In No"
      : "Money Out No";
  // The label says how the entry reaches the payment account's history, so it
  // has to survive an edit.
  const paymentLabel =
    ["Payment account", "Deposit account"].find((label) =>
      descriptionValue(transaction.description, label),
    ) ?? "Cash/Bank";
  let sourceLabel = transaction.kind === "income" ? "Money In" : "Money Out";

  if (transaction.transactionType === "Sale Invoice") {
    sourceLabel = "Product sale";
  } else if (transaction.transactionType === "Bill Due") {
    sourceLabel = "Bill due";
  } else if (transaction.transactionType === "Bill Paid") {
    sourceLabel = "Bill paid";
  } else if (transaction.transactionType === "Expense Payment") {
    sourceLabel = `Expense: ${draft.description.trim() || transaction.displayDescription} (${transaction.categoryName})`;
  }

  return [
    sourceLabel,
    draft.movementNo.trim()
      ? `${movementLabel}: ${draft.movementNo.trim()}`
      : null,
    draft.partyName.trim() ? `Name: ${draft.partyName.trim()}` : null,
    draft.referenceNo.trim() ? `Reference: ${draft.referenceNo.trim()}` : null,
    `Account: ${transaction.accountName}`,
    draft.description.trim()
      ? `Description: ${draft.description.trim()}`
      : null,
    `${paymentLabel}: ${transaction.paymentAccount}`,
    draft.notes.trim() ? `Notes: ${draft.notes.trim()}` : null,
  ]
    .filter(Boolean)
    .join(" | ");
}

function paymentMethod(accountName: string) {
  return accountName.toLowerCase().includes("bank") ? "bank" : "cash";
}
