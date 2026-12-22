"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { DaybookExpenseScope } from "@/components/dashboard/daybook/daybook-expense-ledger";
import {
  AmountTotal,
  DateField,
  DaybookWindow,
  LineAmount,
  LineRow,
  LineSearch,
  LineTable,
  LineText,
  NotesField,
  type SearchOption,
  TextField,
} from "@/components/dashboard/daybook/daybook-form";
import {
  isBadAmount,
  newLineId,
  sumAmounts,
  toAmount,
  todayValue,
  useDaybookMessage,
  useDaybookRefresh,
} from "@/components/dashboard/daybook/use-daybook-form";
import { orpc } from "@/utils/orpc";

type DaybookOpeningStockDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
};

const newLine = () => ({
  accountId: "",
  accountName: "",
  amount: "",
  description: "",
  id: newLineId("opening-stock-line"),
});

type StockLine = ReturnType<typeof newLine>;

const newStockNo = () =>
  `OST-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;

export function DaybookOpeningStockDialog({
  onOpenChange,
  open,
}: DaybookOpeningStockDialogProps) {
  const form = useDaybookMessage();
  const refresh = useDaybookRefresh();
  const { data: chart, isPending: accountsLoading } = useQuery(
    orpc.finance.getChartOfAccounts.queryOptions({ input: {} }),
  );
  const createStock = useMutation(
    orpc.finance.createOpeningStock.mutationOptions(),
  );
  // Only inventory accounts can hold opening stock, each name once.
  const accounts = useMemo<SearchOption[]>(() => {
    const categories = new Map(
      (chart?.categories ?? []).map((category) => [category.id, category.name]),
    );
    const options = new Map<string, SearchOption>();

    for (const account of chart?.accounts ?? []) {
      const category = categories.get(account.categoryId) ?? "";
      const name = account.name.trim().toLowerCase();
      const key = `${account.categoryId}|${name}`;
      const isInventory =
        account.accountType === "ASSET" &&
        (category.trim().toLowerCase() === "inventory" ||
          name.includes("inventory"));

      if (isInventory && !options.has(key)) {
        options.set(key, { id: account.id, name: account.name });
      }
    }

    return [...options.values()].toSorted((first, second) =>
      first.name.localeCompare(second.name),
    );
  }, [chart]);
  const [stockNo, setStockNo] = useState(newStockNo);
  const [openingDate, setOpeningDate] = useState(() => todayValue());
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<StockLine[]>(() => [newLine()]);

  const updateLine = (id: string, change: Partial<StockLine>) =>
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...change } : line)),
    );

  const reset = () => {
    setStockNo(newStockNo());
    setOpeningDate(todayValue());
    setReferenceNo("");
    setNotes("");
    setLines([newLine()]);
  };

  const save = async (closeAfterSave: boolean) => {
    for (const line of lines) {
      if (isBadAmount(line.amount)) {
        return form.fail("Enter a number.", `${line.id}-amount`);
      }
      if (toAmount(line.amount) > 0 && !line.accountId) {
        return form.fail("Choose an account.", `${line.id}-account`);
      }
    }

    const stockLines = lines
      .filter((line) => toAmount(line.amount) > 0)
      .map((line) => ({
        accountId: line.accountId,
        accountName: line.accountName,
        amount: toAmount(line.amount),
        description:
          line.description.trim() || `${line.accountName} introduced by owner`,
      }));

    if (stockLines.length === 0) {
      return form.fail("Enter the amount.", `${lines[0]?.id}-amount`);
    }

    try {
      await createStock.mutateAsync({
        lines: stockLines,
        notes: notes.trim() || undefined,
        openingDate,
        referenceNo: referenceNo.trim() || undefined,
        stockNo: stockNo.trim() || undefined,
      });
    } catch (error) {
      return form.failFrom(
        error,
        "The opening stock could not be saved. Try again.",
      );
    }
    refresh();

    if (closeAfterSave) {
      toast.success("Opening stock saved.");
      onOpenChange(false);
      return;
    }
    reset();
    form.succeed("Opening stock saved.");
  };

  return (
    <DaybookWindow
      description="Record the value of stock you already had when you started."
      extras={false}
      message={form.message}
      onEdit={form.clear}
      onOpenChange={onOpenChange}
      onSave={save}
      open={open}
      saving={createStock.isPending}
      title="Opening Stock"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_200px]">
        <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
          <TextField
            id="opening-stock-name"
            label="Name"
            readOnly
            value="Owner Capital"
          />
          <TextField
            id="opening-stock-no"
            label="Stock No"
            onChange={setStockNo}
            value={stockNo}
          />
          <DateField
            id="opening-stock-date"
            label="Date"
            onChange={setOpeningDate}
            value={openingDate}
          />
          <TextField
            id="opening-stock-reference"
            label="Reference No"
            onChange={setReferenceNo}
            value={referenceNo}
          />
          <TextField
            id="opening-stock-method"
            label="Method"
            readOnly
            value="Opening Balance"
          />
          <TextField
            id="opening-stock-account"
            label="Account"
            readOnly
            value="Owner Capital"
          />
        </div>
        <AmountTotal value={sumAmounts(lines, (line) => line.amount)} />
      </div>

      <LineTable
        columns={[
          { label: "Account Name", required: true },
          { label: "Description" },
          { align: "right", label: "Amount", required: true },
        ]}
        onAdd={() => setLines((current) => [...current, newLine()])}
        onClear={() => setLines([newLine()])}
      >
        {lines.map((line, index) => (
          <LineRow
            key={line.id}
            number={index + 1}
            onRemove={() =>
              setLines((current) =>
                current.length === 1
                  ? [newLine()]
                  : current.filter((item) => item.id !== line.id),
              )
            }
          >
            <LineSearch
              error={
                line.accountId ? undefined : form.errorOf(`${line.id}-account`)
              }
              id={`${line.id}-account`}
              label="Account Name"
              loading={accountsLoading}
              noun="inventory account"
              onPick={(option) =>
                updateLine(line.id, {
                  accountId: option.id,
                  accountName: option.name,
                })
              }
              options={accounts}
              required
              value={line.accountName}
            />
            <LineText
              id={`${line.id}-description`}
              label="Description"
              onChange={(description) => updateLine(line.id, { description })}
              placeholder="Optional"
              value={line.description}
            />
            <LineAmount
              error={form.errorOf(`${line.id}-amount`)}
              id={`${line.id}-amount`}
              label="Amount"
              onChange={(amount) => updateLine(line.id, { amount })}
              required
              value={line.amount}
            />
          </LineRow>
        ))}
      </LineTable>

      <NotesField id="opening-stock-notes" onChange={setNotes} value={notes} />
    </DaybookWindow>
  );
}
