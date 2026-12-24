"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { applyDaybookSupplierBillPayment } from "@/components/dashboard/daybook/daybook-bill-ledger";
import {
  buildDaybookBillPayeeOptions,
  findPayee,
  toPayeeSearchOptions,
} from "@/components/dashboard/daybook/daybook-bill-payees";
import {
  addDaybookExpense,
  createDaybookExpenseId,
  DAYBOOK_EXPENSE_CATEGORIES,
  type DaybookExpenseScope,
} from "@/components/dashboard/daybook/daybook-expense-ledger";
import {
  AmountTotal,
  AttachmentsField,
  ChoiceField,
  DateField,
  DaybookWindow,
  LineAmount,
  LineChoice,
  LineRow,
  LineTable,
  LineText,
  NotesField,
  PaymentAccountField,
  SearchField,
  TextField,
} from "@/components/dashboard/daybook/daybook-form";
import { taka } from "@/components/dashboard/daybook/daybook-notifications";
import { useDaybookBills } from "@/components/dashboard/daybook/use-daybook-bills";
import {
  balanceProblem,
  isBadAmount,
  sumAmounts,
  toAmount,
  todayValue,
  useDaybookMessage,
  useDaybookPaymentAccount,
  useDaybookRefresh,
} from "@/components/dashboard/daybook/use-daybook-form";
import { useDaybookProductPurchases } from "@/components/dashboard/daybook/use-daybook-product-purchases";
import { useRetailerSuppliers } from "@/components/dashboard/daybook/use-retailer-suppliers";
import { orpc } from "@/utils/orpc";

type DaybookExpenseDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
};

const PAYMENT_METHODS = [
  "Cash",
  "Cheque",
  "Card",
  "Mobile Banking",
  "Bank Transfer",
].map((method) => ({ label: method, value: method }));

const CATEGORIES = DAYBOOK_EXPENSE_CATEGORIES.map((category) => ({
  label: category,
  value: category,
}));

const newLine = () => ({
  amount: "",
  category: DAYBOOK_EXPENSE_CATEGORIES[0] as string,
  description: "",
  id: createDaybookExpenseId("expense-line"),
});

type ExpenseLine = ReturnType<typeof newLine>;

export function DaybookExpenseDialog({
  onOpenChange,
  open,
  scope,
}: DaybookExpenseDialogProps) {
  const form = useDaybookMessage();
  const refresh = useDaybookRefresh();
  const payment = useDaybookPaymentAccount("out");
  const createExpense = useMutation(
    orpc.finance.createDaybookExpense.mutationOptions(),
  );
  const savedSuppliers = useRetailerSuppliers(scope);
  const suppliers = buildDaybookBillPayeeOptions({
    bills: useDaybookBills(scope),
    externalPayees: savedSuppliers,
    partyType: "supplier",
    productPurchases: useDaybookProductPurchases(scope),
  });
  const [payee, setPayee] = useState("");
  const [paymentDate, setPaymentDate] = useState(() => todayValue());
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [referenceNo, setReferenceNo] = useState("");
  const [memo, setMemo] = useState("");
  const [lines, setLines] = useState<ExpenseLine[]>(() => [
    newLine(),
    newLine(),
  ]);
  const total = sumAmounts(lines, (line) => line.amount);
  const payeeDue = findPayee(suppliers, payee)?.previousBillAmount ?? 0;

  const updateLine = (id: string, change: Partial<ExpenseLine>) =>
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...change } : line)),
    );

  const reset = () => {
    setPayee("");
    setPaymentDate(todayValue());
    setPaymentMethod("Cash");
    setReferenceNo("");
    setMemo("");
    setLines([newLine(), newLine()]);
    payment.reset();
  };

  const save = async (closeAfterSave: boolean) => {
    const { account } = payment;

    if (!account) {
      return form.fail("Choose a payment account.", "expense-payment-account");
    }
    const badLine = lines.find((line) => isBadAmount(line.amount));
    if (badLine) return form.fail("Enter a number.", `${badLine.id}-amount`);

    const expenseLines = lines
      .filter((line) => toAmount(line.amount) > 0)
      .map((line) => ({
        amount: toAmount(line.amount),
        category: line.category,
        description: line.description.trim(),
      }));

    if (expenseLines.length === 0) {
      return form.fail("Enter the amount.", `${lines[0]?.id}-amount`);
    }
    const shortfall = balanceProblem(account, total);
    if (shortfall) return form.fail(shortfall, "expense-payment-account");

    let serverExpenseIds: number[];
    try {
      const result = await createExpense.mutateAsync({
        lines: expenseLines,
        memo: memo.trim() || undefined,
        payee: payee || undefined,
        paymentAccountId: account.id,
        paymentDate,
        paymentMethod: payment.kind,
        referenceNo: referenceNo.trim() || undefined,
        supplierId: savedSuppliers.find(
          (supplier) =>
            supplier.name.trim().toLowerCase() === payee.trim().toLowerCase(),
        )?.id,
      });
      serverExpenseIds = result.expenses.map((expense) => expense.id);
    } catch (error) {
      return form.failFrom(error, "The expense could not be saved. Try again.");
    }

    addDaybookExpense({
      createdAt: new Date().toISOString(),
      id: createDaybookExpenseId("daybook-expense"),
      isSynced: true,
      lines: expenseLines.map((line) => ({
        ...line,
        id: createDaybookExpenseId("saved-expense-line"),
      })),
      memo: memo.trim(),
      payee: payee || "Expense",
      paymentAccountId: account.id,
      paymentAccountName: account.name,
      paymentAccountType: payment.kind,
      paymentDate,
      paymentMethod,
      referenceNo: referenceNo.trim(),
      scope,
      serverExpenseIds,
      total,
    });
    applyDaybookSupplierBillPayment({
      amount: total,
      scope,
      supplierName: payee,
    });
    refresh();

    if (closeAfterSave) {
      toast.success("Expense saved.");
      onOpenChange(false);
      return;
    }
    reset();
    form.succeed("Expense saved.");
  };

  return (
    <DaybookWindow
      description="Record money you spent from cash or bank."
      message={form.message}
      onEdit={form.clear}
      onOpenChange={onOpenChange}
      onSave={save}
      open={open}
      saving={createExpense.isPending}
      title="Expense"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="grid items-start gap-5 md:grid-cols-2">
          <SearchField
            hint={
              payeeDue > 0 ? (
                <span className="text-amber-700">Due {taka(payeeDue)}</span>
              ) : undefined
            }
            id="expense-payee"
            label="Payee"
            noun="payee"
            onPick={(option) => setPayee(option.name)}
            onTyped={setPayee}
            options={toPayeeSearchOptions(suppliers)}
            value={payee}
          />
          <PaymentAccountField
            choice={payment}
            error={form.errorOf("expense-payment-account")}
            id="expense-payment-account"
          />
        </div>
        <AmountTotal value={total} />
      </div>

      <div className="grid items-start gap-5 md:grid-cols-3">
        <DateField
          id="expense-payment-date"
          label="Payment Date"
          onChange={setPaymentDate}
          value={paymentDate}
        />
        <ChoiceField
          id="expense-payment-method"
          label="Payment Method"
          onChange={setPaymentMethod}
          options={PAYMENT_METHODS}
          value={paymentMethod}
        />
        <TextField
          id="expense-reference"
          label="Reference No"
          onChange={setReferenceNo}
          value={referenceNo}
        />
      </div>

      <LineTable
        columns={[
          { label: "Category" },
          { label: "Description" },
          { align: "right", label: "Amount", required: true },
        ]}
        onAdd={() => setLines((current) => [...current, newLine()])}
        onClear={() => setLines([newLine(), newLine()])}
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
            <LineChoice
              id={`${line.id}-category`}
              label="Category"
              onChange={(category) => updateLine(line.id, { category })}
              options={CATEGORIES}
              value={line.category}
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

      <div className="grid gap-6 lg:grid-cols-2">
        <NotesField
          id="expense-memo"
          label="Memo"
          onChange={setMemo}
          value={memo}
        />
        <AttachmentsField />
      </div>
    </DaybookWindow>
  );
}
