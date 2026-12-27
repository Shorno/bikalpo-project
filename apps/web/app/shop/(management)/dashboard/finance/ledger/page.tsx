"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDownIcon,
  DownloadIcon,
  Loader2Icon,
  RefreshCcwIcon,
  SaveIcon,
  Trash2Icon,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AccountEditButton } from "@/components/dashboard/finance/account-edit-button";
import { ACCOUNT_TYPES } from "@/components/dashboard/finance/chart-of-accounts-data";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Textarea } from "@/components/ui/textarea";
import { downloadCsv } from "@/lib/download-csv";
import { orpc } from "@/utils/orpc";

type LedgerTransaction = {
  amount: string;
  balance: string;
  date: string;
  description: string;
  direction: "credit" | "debit";
  editable: boolean;
  id: number;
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
  period: {
    endDate: string;
    startDate: string;
  };
  typeTotals: Record<string, string | undefined>;
};

type SelectedLedgerTransaction = LedgerTransaction & {
  accountBalance: string;
  accountName: string;
  accountType: string;
};

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  const parsed = Number.parseFloat(value ?? "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

function money(value: number | string | null | undefined) {
  const numeric = toNumber(value);
  const sign = numeric < 0 ? "-" : "";

  return `${sign}\u09F3${Math.abs(numeric).toLocaleString("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  })}`;
}

function dateValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateValueFromParts(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(
    2,
    "0",
  )}`;
}

function formatDate(value: string) {
  const [rawYear, rawMonth, rawDay] = value.split("-");
  const year = Number.parseInt(rawYear ?? "", 10);
  const month = Number.parseInt(rawMonth ?? "", 10);
  const day = Number.parseInt(rawDay ?? "", 10);

  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

const headerButton =
  "h-9 rounded-full border-blue-600 px-2.5 has-[>svg]:px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 hover:text-blue-800 sm:h-10 sm:px-5 sm:has-[>svg]:px-5 sm:text-sm";

export default function LedgerPage() {
  const today = new Date();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const initialAccountId = searchParams.get("accountId") ?? "all";
  const [accountId, setAccountId] = useState(initialAccountId);
  const [startDate, setStartDate] = useState(
    dateValueFromParts(today.getFullYear(), 1, 1),
  );
  const [endDate, setEndDate] = useState(dateValue(today));
  const [selectedTransaction, setSelectedTransaction] =
    useState<SelectedLedgerTransaction | null>(null);
  const [draftAmount, setDraftAmount] = useState("");

  const ledgerQuery = useQuery(
    orpc.finance.getGeneralLedger.queryOptions({
      input: {
        accountId,
        endDate,
        startDate,
      },
    }),
  );
  const report = ledgerQuery.data as LedgerReport | undefined;
  const allAccountsQuery = useQuery(
    orpc.finance.getGeneralLedger.queryOptions({
      input: {
        accountId: "all",
        endDate,
        startDate,
      },
    }),
  );
  const accountOptions = (allAccountsQuery.data as LedgerReport | undefined)
    ?.accounts;
  const updateMutation = useMutation({
    mutationFn: (input: { amount: number; id: number }) =>
      orpc.finance.updateLedgerTransaction.call(input),
    onSuccess: () => {
      invalidateReports();
      setSelectedTransaction(null);
      toast.success("Transaction updated");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const deleteMutation = useMutation({
    mutationFn: (input: { id: number }) =>
      orpc.finance.deleteLedgerTransaction.call(input),
    onSuccess: () => {
      invalidateReports();
      setSelectedTransaction(null);
      toast.success("Transaction deleted");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const totals = useMemo(
    () => ({
      accountCount: report?.accounts.length ?? 0,
      transactionCount:
        report?.accounts.reduce(
          (sum, account) => sum + account.transactions.length,
          0,
        ) ?? 0,
    }),
    [report],
  );

  function invalidateReports() {
    queryClient.invalidateQueries({
      queryKey: orpc.finance.getGeneralLedger.key(),
    });
    queryClient.invalidateQueries({
      queryKey: orpc.finance.getPaymentAccounts.key(),
    });
    queryClient.invalidateQueries({
      queryKey: orpc.balanceSheet.getBalanceSheet.key(),
    });
    queryClient.invalidateQueries({
      queryKey: orpc.profitLoss.getMonthlyPnL.key(),
    });
  }

  const draftSignedAmount = selectedTransaction
    ? (toNumber(selectedTransaction.signedAmount) < 0 ? -1 : 1) *
      Math.abs(toNumber(draftAmount))
    : 0;
  const draftBalanceAfter = selectedTransaction
    ? toNumber(selectedTransaction.balance) -
      toNumber(selectedTransaction.signedAmount) +
      draftSignedAmount
    : 0;

  function openTransaction(
    transaction: LedgerTransaction,
    account: LedgerAccount,
  ) {
    setSelectedTransaction({
      ...transaction,
      accountBalance: account.balance,
      accountName: account.name,
      accountType: account.accountType,
    });
    setDraftAmount(String(toNumber(transaction.amount)));
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="whitespace-nowrap text-lg font-bold text-slate-950 sm:text-3xl">
          General Ledger
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          {accountId === "all" ? null : (
            <AccountEditButton
              accountId={report?.accounts[0]?.id ?? accountId}
              className={headerButton}
              onSaved={setAccountId}
            />
          )}
          <Button
            className={headerButton}
            disabled={!report || report.accounts.length === 0}
            onClick={() => report && exportLedger(report)}
            type="button"
            variant="outline"
          >
            <DownloadIcon />
            Export
            <ChevronDownIcon />
          </Button>
        </div>
      </div>

      <div className="rounded-lg bg-slate-100 p-3 sm:p-5">
        <div className="grid grid-cols-2 items-end gap-3 sm:gap-4 lg:grid-cols-[minmax(180px,1fr)_minmax(140px,220px)_minmax(140px,220px)_auto]">
          <div className="-order-2 grid min-w-0 gap-2 lg:order-none">
            <Label>Account</Label>
            <Select onValueChange={setAccountId} value={accountId}>
              <SelectTrigger className="h-10 max-w-full border-blue-200 bg-white *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate data-[size=default]:h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Accounts</SelectItem>
                {(accountOptions ?? []).map((account) => (
                  <SelectItem key={account.id} value={account.id}>
                    {account.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DateInput
            label="Start Date"
            onChange={setStartDate}
            value={startDate}
          />
          <DateInput label="End Date" onChange={setEndDate} value={endDate} />
          <Button
            className="-order-1 h-10 justify-self-end rounded-full bg-blue-600 px-4 hover:bg-blue-700 lg:order-none lg:px-5"
            disabled={ledgerQuery.isFetching}
            onClick={() => void ledgerQuery.refetch()}
            type="button"
          >
            {ledgerQuery.isFetching ? (
              <Loader2Icon className="animate-spin" />
            ) : (
              <RefreshCcwIcon />
            )}
            Update Report
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <p className="text-slate-500 text-xs uppercase">Accounts</p>
          <p className="mt-1 font-bold text-2xl text-slate-950">
            {totals.accountCount}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <p className="text-slate-500 text-xs uppercase">Transactions</p>
          <p className="mt-1 font-bold text-2xl text-slate-950">
            {totals.transactionCount}
          </p>
        </div>
      </div>

      {ledgerQuery.isLoading ? (
        <div className="flex min-h-80 items-center justify-center">
          <Loader2Icon className="size-8 animate-spin text-slate-400" />
        </div>
      ) : report && report.accounts.length > 0 ? (
        <LedgerTable onOpen={openTransaction} report={report} />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-slate-500">
          No non-zero ledger accounts found for this period.
        </div>
      )}

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setSelectedTransaction(null);
          }
        }}
        open={Boolean(selectedTransaction)}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto bg-slate-50 p-0 sm:max-w-4xl">
          <DialogHeader className="border-slate-200 border-b bg-white px-5 py-4">
            <DialogTitle className="text-2xl font-bold text-slate-950">
              Ledger Transaction
            </DialogTitle>
            <DialogDescription>
              {selectedTransaction?.editable === false
                ? "This system-generated accounting entry is read-only."
                : "Edit the amount or delete this entry. Both of its accounts change together."}
            </DialogDescription>
          </DialogHeader>
          {selectedTransaction ? (
            <div className="space-y-5 px-5 py-5">
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_220px]">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label>Account</Label>
                    <Input
                      className="h-10 bg-white"
                      readOnly
                      value={selectedTransaction.accountName}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>Account Type</Label>
                    <Input
                      className="h-10 bg-white"
                      readOnly
                      value={selectedTransaction.accountType}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>Date</Label>
                    <Input
                      className="h-10 bg-white"
                      readOnly
                      value={formatDate(selectedTransaction.date)}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>Transaction Type</Label>
                    <Input
                      className="h-10 bg-white"
                      readOnly
                      value={selectedTransaction.transactionType}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>Reference</Label>
                    <Input
                      className="h-10 bg-white"
                      readOnly
                      value={`${selectedTransaction.referenceType} #${selectedTransaction.referenceId}`}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>Direction</Label>
                    <Input
                      className="h-10 bg-white"
                      readOnly
                      value={
                        selectedTransaction.direction === "credit"
                          ? "Credit"
                          : "Debit"
                      }
                    />
                  </div>
                </div>
                <div className="rounded-lg bg-white p-4 text-right">
                  <div className="font-semibold text-slate-500 text-xs uppercase">
                    Balance After
                  </div>
                  <div className="mt-2 font-bold text-2xl text-slate-950 tabular-nums">
                    {money(draftBalanceAfter)}
                  </div>
                  <div className="mt-3 text-slate-500 text-xs">
                    Current {money(selectedTransaction.accountBalance)}
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-lg border border-slate-200">
                <div className="border-slate-200 border-b bg-slate-50 px-4 py-3 font-semibold text-slate-700 text-xs uppercase">
                  Transaction details
                </div>
                <div className="grid gap-4 bg-white px-4 py-4">
                  <div className="grid gap-1.5">
                    <Label>Description</Label>
                    <Textarea
                      className="min-h-28 resize-y bg-white leading-relaxed"
                      readOnly
                      value={selectedTransaction.description}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label>Amount</Label>
                      <Input
                        className="h-10 text-right tabular-nums"
                        inputMode="decimal"
                        onChange={(event) => setDraftAmount(event.target.value)}
                        readOnly={selectedTransaction.editable === false}
                        value={draftAmount}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label>Balance Impact</Label>
                      <Input
                        className="h-10 bg-white text-right tabular-nums"
                        readOnly
                        value={money(draftSignedAmount)}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
          <DialogFooter className="mx-0 mb-0 border-slate-200 border-t bg-white px-5 py-4 sm:justify-between">
            {selectedTransaction?.editable === false ? (
              <Button
                className="ml-auto"
                onClick={() => setSelectedTransaction(null)}
                type="button"
                variant="outline"
              >
                Close
              </Button>
            ) : (
              <>
                <Button
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  disabled={!selectedTransaction || deleteMutation.isPending}
                  onClick={() => {
                    if (
                      selectedTransaction &&
                      window.confirm("Delete this ledger transaction?")
                    ) {
                      deleteMutation.mutate({ id: selectedTransaction.id });
                    }
                  }}
                  type="button"
                  variant="ghost"
                >
                  <Trash2Icon />
                  Delete
                </Button>
                <Button
                  disabled={!selectedTransaction || updateMutation.isPending}
                  onClick={() => {
                    if (!selectedTransaction) {
                      return;
                    }

                    updateMutation.mutate({
                      amount: toNumber(draftAmount),
                      id: selectedTransaction.id,
                    });
                  }}
                  type="button"
                >
                  <SaveIcon />
                  Save
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
  return (
    <div className="grid min-w-0 gap-2">
      <Label>{label}</Label>
      <DatePicker
        className="h-10 border-blue-200 bg-white"
        closeOnSelect
        displayFormat="d MMM yyyy"
        fromYear={2020}
        label={label}
        onChange={(next) => next && onChange(next)}
        value={value}
      />
    </div>
  );
}

/**
 * A phone shows the document's number, as in the client's drawing, or what
 * the entry is about when it has none. Opening the row shows all of it.
 */
function shortDescription(description: string) {
  return (
    description.match(/\b[A-Z]+-\d+(?:-[A-Z\d]+)*\b/)?.[0] ??
    description.match(/\bName: ([^|]+)/)?.[1]?.trim() ??
    description.split(" | ")[0]
  );
}

const LEDGER_HEADS = [
  "Date",
  "Transaction Type",
  "Description",
  "Amount",
] as const;
const cellClass = "px-1.5 py-3 align-top sm:px-3";
const firstCellClass = "py-3 pr-1.5 pl-2 align-top sm:px-3 sm:pl-8";

/** Four columns on every screen, as in the client's Finance.pdf part 5. */
function LedgerTable({
  onOpen,
  report,
}: {
  onOpen: (transaction: LedgerTransaction, account: LedgerAccount) => void;
  report: LedgerReport;
}) {
  return (
    <table className="w-full table-fixed border-collapse text-[11px] sm:text-sm">
      <colgroup>
        <col className="w-[18%] sm:w-[16%]" />
        <col className="w-[26%] sm:w-[18%]" />
        <col />
        <col className="w-[27%] sm:w-[18%]" />
      </colgroup>
      {accountTypesOf(report).map((type) => (
        <tbody key={type}>
          <BandRow
            amount={report.typeTotals[type] ?? "0"}
            className="bg-slate-300 py-3 pl-2 sm:pl-4"
            name={type}
          />
          {report.accounts
            .filter((account) => account.accountType === type)
            .map((account) => (
              <LedgerAccountRows
                account={account}
                key={account.id}
                onOpen={onOpen}
              />
            ))}
        </tbody>
      ))}
    </table>
  );
}

function BandRow({
  amount,
  className,
  name,
}: {
  amount: string;
  className: string;
  name: string;
}) {
  return (
    <tr>
      <th
        className={`${className} pr-1.5 text-left text-xs font-bold text-slate-950 sm:pr-3 sm:text-sm`}
        colSpan={4}
      >
        <div className="flex items-center justify-between gap-4">
          <span>{name}</span>
          <span className="whitespace-nowrap tabular-nums">
            {money(amount)}
          </span>
        </div>
      </th>
    </tr>
  );
}

function BalanceRow({ amount, label }: { amount: string; label: string }) {
  return (
    <tr className="border-b border-slate-200">
      <td className={`${firstCellClass} text-slate-500`} colSpan={3}>
        {label}
      </td>
      <td
        className={`${cellClass} whitespace-nowrap text-right font-semibold tabular-nums`}
      >
        {money(amount)}
      </td>
    </tr>
  );
}

function LedgerAccountRows({
  account,
  onOpen,
}: {
  account: LedgerAccount;
  onOpen: (transaction: LedgerTransaction, account: LedgerAccount) => void;
}) {
  return (
    <>
      <BandRow
        amount={account.balance}
        className="bg-slate-100 py-2.5 pl-2 sm:pl-8"
        name={account.name}
      />
      <tr className="border-b border-slate-200 text-[10px] text-slate-500 uppercase sm:text-xs">
        {LEDGER_HEADS.map((head, index) => (
          <th
            className={`${index === 0 ? firstCellClass : cellClass} py-2 ${
              head === "Amount" ? "text-right" : "text-left"
            }`}
            key={head}
          >
            {head}
          </th>
        ))}
      </tr>
      <BalanceRow amount={account.openingBalance} label="Opening Balance" />
      {account.transactions.map((transaction) => (
        <tr
          className="cursor-pointer border-b border-slate-200 hover:bg-blue-50"
          key={`${account.id}-${transaction.id}`}
          onClick={() => onOpen(transaction, account)}
        >
          <td className={`${firstCellClass} text-slate-600`}>
            {formatDate(transaction.date)}
          </td>
          <td className={`${cellClass} font-medium text-slate-800`}>
            {transaction.transactionType}
          </td>
          <td className={`${cellClass} text-slate-600`}>
            <span className="wrap-anywhere sm:hidden">
              {shortDescription(
                transaction.description || transaction.referenceType,
              )}
            </span>
            <span className="wrap-anywhere hidden sm:line-clamp-2">
              {transaction.description || transaction.referenceType}
            </span>
          </td>
          <td
            className={`${cellClass} whitespace-nowrap text-right font-medium tabular-nums`}
          >
            {money(transaction.signedAmount)}
          </td>
        </tr>
      ))}
      <BalanceRow amount={account.balance} label="Closing Balance" />
      <tr>
        <td className="py-2 sm:py-3" colSpan={4} />
      </tr>
    </>
  );
}

function accountTypesOf(report: LedgerReport) {
  return ACCOUNT_TYPES.filter((type) =>
    report.accounts.some((account) => account.accountType === type),
  );
}

/** The same rows as on the page, for Excel. */
function exportLedger(report: LedgerReport) {
  const lines: Array<Array<string | number>> = [
    ["Account Type", "Account", ...LEDGER_HEADS],
  ];
  for (const type of accountTypesOf(report)) {
    for (const account of report.accounts) {
      if (account.accountType !== type) continue;
      const head = [type, account.name];
      lines.push(
        [...head, "Opening Balance", "", "", toNumber(account.openingBalance)],
        ...account.transactions.map((item) => [
          ...head,
          item.date,
          item.transactionType,
          item.description,
          toNumber(item.signedAmount),
        ]),
        [...head, "Closing Balance", "", "", toNumber(account.balance)],
      );
    }
  }
  downloadCsv(
    `general-ledger-${report.period.startDate}-to-${report.period.endDate}.csv`,
    lines,
  );
}
