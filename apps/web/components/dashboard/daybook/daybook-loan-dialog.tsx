"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { DaybookExpenseScope } from "@/components/dashboard/daybook/daybook-expense-ledger";
import {
  AmountTotal,
  AttachmentsField,
  DateField,
  DaybookWindow,
  LineAmount,
  LineChoice,
  LineRow,
  LineTable,
  LineText,
  NotesField,
  PaymentAccountField,
  PaymentMethodField,
  TextField,
} from "@/components/dashboard/daybook/daybook-form";
import {
  addDaybookLoan,
  createDaybookLoanId,
} from "@/components/dashboard/daybook/daybook-loan-ledger";
import {
  isBadAmount,
  sumAmounts,
  toAmount,
  todayValue,
  useDaybookMessage,
  useDaybookPaymentAccount,
  useDaybookRefresh,
} from "@/components/dashboard/daybook/use-daybook-form";
import { orpc } from "@/utils/orpc";

type DaybookLoanDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
};

const newLine = () => ({
  amount: "",
  description: "",
  id: createDaybookLoanId("loan-line"),
  loanType: "Business Loan",
});

type LoanLine = ReturnType<typeof newLine>;

export function DaybookLoanDialog({
  onOpenChange,
  open,
  scope,
}: DaybookLoanDialogProps) {
  const form = useDaybookMessage();
  const refresh = useDaybookRefresh();
  const payment = useDaybookPaymentAccount("in");
  const { data: loanData } = useQuery(
    orpc.finance.getLoanAccounts.queryOptions({ input: {} }),
  );
  const { data: chartData } = useQuery(
    orpc.finance.getChartOfAccounts.queryOptions({ input: {} }),
  );
  const createLoan = useMutation(
    orpc.finance.createLoanReceived.mutationOptions(),
  );
  // The loan accounts plus any other account under Business Loan, once each.
  const loanTypes = useMemo(() => {
    const loanCategories = new Set(
      (chartData?.categories ?? [])
        .filter(
          (category) =>
            category.accountType === "LIABILITY" &&
            ["business loan", "loan payable"].includes(
              category.name.trim().toLowerCase(),
            ),
        )
        .map((category) => category.id),
    );
    const names = [
      ...(loanData?.accounts ?? []),
      ...(chartData?.accounts ?? []).filter(
        (account) =>
          account.accountType === "LIABILITY" &&
          loanCategories.has(account.categoryId),
      ),
    ].map((account) => account.name);

    return [
      ...new Map(
        names.map((name) => [name.trim().toLowerCase(), name]),
      ).values(),
    ]
      .toSorted((first, second) => first.localeCompare(second))
      .map((name) => ({ label: name, value: name }));
  }, [chartData, loanData]);
  const [lender, setLender] = useState("");
  const [receiveDate, setReceiveDate] = useState(() => todayValue());
  const [referenceNo, setReferenceNo] = useState("");
  const [loanNo, setLoanNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LoanLine[]>(() => [newLine()]);
  const total = sumAmounts(lines, (line) => line.amount);

  const updateLine = (id: string, change: Partial<LoanLine>) =>
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...change } : line)),
    );

  const reset = () => {
    setLender("");
    setReceiveDate(todayValue());
    setReferenceNo("");
    setLoanNo("");
    setNotes("");
    setLines([newLine()]);
    payment.reset();
  };

  const save = async (closeAfterSave: boolean) => {
    const { account } = payment;

    if (!account) {
      return form.fail("Choose a deposit account.", "loan-deposit-account");
    }
    const badLine = lines.find((line) => isBadAmount(line.amount));
    if (badLine) return form.fail("Enter a number.", `${badLine.id}-amount`);

    const loanLines = lines
      .filter((line) => toAmount(line.amount) > 0)
      .map((line) => ({
        amount: toAmount(line.amount),
        description: line.description.trim() || "Loan Received",
        loanType: line.loanType,
      }));

    if (loanLines.length === 0) {
      return form.fail("Enter the loan amount.", `${lines[0]?.id}-amount`);
    }

    try {
      await createLoan.mutateAsync({
        lender: lender.trim() || undefined,
        lines: loanLines,
        loanNo: loanNo.trim() || undefined,
        notes: notes.trim() || undefined,
        paymentAccountId: account.id,
        paymentMethod: payment.kind,
        receiveDate,
        referenceNo: referenceNo.trim() || undefined,
      });
    } catch (error) {
      return form.failFrom(error, "The loan could not be saved. Try again.");
    }

    addDaybookLoan({
      createdAt: new Date().toISOString(),
      id: createDaybookLoanId("daybook-loan"),
      isSynced: true,
      lender: lender.trim() || "Lender",
      lines: loanLines.map((line) => ({
        ...line,
        id: createDaybookLoanId("saved-loan-line"),
      })),
      loanNo: loanNo.trim(),
      notes: notes.trim(),
      paymentAccountId: account.id,
      paymentAccountName: account.name,
      paymentAccountType: payment.kind,
      paymentMethod: payment.kind,
      receiveDate,
      referenceNo: referenceNo.trim(),
      scope,
      total,
    });
    refresh();

    if (closeAfterSave) {
      toast.success("Loan saved.");
      onOpenChange(false);
      return;
    }
    reset();
    form.succeed("Loan saved.");
  };

  return (
    <DaybookWindow
      description="Record a loan you received in cash or bank."
      message={form.message}
      onEdit={form.clear}
      onOpenChange={onOpenChange}
      onSave={save}
      open={open}
      saving={createLoan.isPending}
      title="Loan Received"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="grid items-start gap-5 md:grid-cols-2">
          <TextField
            id="loan-lender"
            label="Lender"
            onChange={setLender}
            placeholder="Bank, person or organization"
            value={lender}
          />
          <PaymentAccountField
            choice={payment}
            error={form.errorOf("loan-deposit-account")}
            id="loan-deposit-account"
            label="Deposit Account"
          />
        </div>
        <AmountTotal value={total} />
      </div>

      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
        <DateField
          id="loan-receive-date"
          label="Receive Date"
          onChange={setReceiveDate}
          value={receiveDate}
        />
        <PaymentMethodField choice={payment} id="loan-payment-method" />
        <TextField
          id="loan-reference"
          label="Reference No"
          onChange={setReferenceNo}
          value={referenceNo}
        />
        <TextField
          id="loan-no"
          label="Loan No"
          onChange={setLoanNo}
          value={loanNo}
        />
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
            <LineChoice
              id={`${line.id}-account`}
              label="Account Name"
              onChange={(loanType) => updateLine(line.id, { loanType })}
              options={loanTypes}
              placeholder="Select account"
              required
              value={line.loanType}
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
        <NotesField id="loan-notes" onChange={setNotes} value={notes} />
        <AttachmentsField />
      </div>
    </DaybookWindow>
  );
}
