"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  buildDaybookBillPayeeOptions,
  toPayeeSearchOptions,
} from "@/components/dashboard/daybook/daybook-bill-payees";
import {
  addDaybookCustomerAdvance,
  createDaybookCustomerAdvanceId,
} from "@/components/dashboard/daybook/daybook-customer-advance-ledger";
import type { DaybookExpenseScope } from "@/components/dashboard/daybook/daybook-expense-ledger";
import {
  AttachmentsField,
  DateField,
  DaybookWindow,
  LineAmount,
  LineFixed,
  LineRow,
  LineTable,
  LineText,
  NotesField,
  PaymentAccountField,
  PaymentMethodField,
  SearchField,
  TextField,
} from "@/components/dashboard/daybook/daybook-form";
import { taka } from "@/components/dashboard/daybook/daybook-notifications";
import { useDaybookBills } from "@/components/dashboard/daybook/use-daybook-bills";
import {
  isBadAmount,
  toAmount,
  todayValue,
  useDaybookCustomers,
  useDaybookMessage,
  useDaybookPaymentAccount,
  useDaybookRefresh,
} from "@/components/dashboard/daybook/use-daybook-form";
import { useDaybookProductSales } from "@/components/dashboard/daybook/use-daybook-product-sales";
import { Field, FieldTitle } from "@/components/ui/field";
import { orpc } from "@/utils/orpc";

type DaybookCustomerAdvanceDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
};

const ADVANCE_TYPE = "Customer Advance";

export function DaybookCustomerAdvanceDialog({
  onOpenChange,
  open,
  scope,
}: DaybookCustomerAdvanceDialogProps) {
  const form = useDaybookMessage();
  const refresh = useDaybookRefresh();
  const payment = useDaybookPaymentAccount("in");
  const createAdvance = useMutation(
    orpc.finance.createCustomerAdvancePayment.mutationOptions(),
  );
  const customers = buildDaybookBillPayeeOptions({
    bills: useDaybookBills(scope),
    externalPayees: useDaybookCustomers(scope),
    partyType: "customer",
    productSales: useDaybookProductSales(scope),
  });
  const [customer, setCustomer] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [receiveDate, setReceiveDate] = useState(() => todayValue());
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const total = toAmount(amount);

  const reset = () => {
    setCustomer("");
    setCustomerId("");
    setReferenceNo("");
    setReceiveDate(todayValue());
    setDescription("");
    setAmount("");
    setNotes("");
    payment.reset();
  };

  const save = async (closeAfterSave: boolean) => {
    const { account } = payment;

    if (!customer) {
      return form.fail("Choose a customer.", "customer-advance-customer");
    }
    if (!account) {
      return form.fail(
        "Choose a deposit account.",
        "customer-advance-deposit-account",
      );
    }
    if (isBadAmount(amount)) {
      return form.fail("Enter a number.", "customer-advance-amount");
    }
    if (total <= 0) {
      return form.fail("Enter the amount.", "customer-advance-amount");
    }

    const savedDescription = description.trim() || "Advance Payment Received";

    try {
      await createAdvance.mutateAsync({
        advanceType: ADVANCE_TYPE,
        amount: total,
        customer,
        customerId: customerId.trim() || undefined,
        depositAccountId: account.id,
        description: savedDescription,
        notes: notes.trim() || undefined,
        paymentMethod: payment.kind,
        receiveDate,
        referenceNo: referenceNo.trim() || undefined,
      });
    } catch (error) {
      return form.failFrom(error, "The advance could not be saved. Try again.");
    }

    addDaybookCustomerAdvance({
      advanceType: ADVANCE_TYPE,
      amount: total,
      createdAt: new Date().toISOString(),
      customer,
      customerId: customerId.trim(),
      depositAccountId: account.id,
      depositAccountName: account.name,
      depositAccountType: payment.kind,
      description: savedDescription,
      id: createDaybookCustomerAdvanceId("daybook-customer-advance"),
      isSynced: true,
      notes: notes.trim(),
      paymentMethod: payment.kind,
      receiveDate,
      referenceNo: referenceNo.trim(),
      scope,
    });
    refresh();

    if (closeAfterSave) {
      toast.success("Customer advance saved.");
      onOpenChange(false);
      return;
    }
    reset();
    form.succeed("Customer advance saved.");
  };

  return (
    <DaybookWindow
      description="Record money a customer paid you before delivery."
      message={form.message}
      onEdit={form.clear}
      onOpenChange={onOpenChange}
      onSave={save}
      open={open}
      saving={createAdvance.isPending}
      title="Customer Advance"
      width="medium"
    >
      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
        <SearchField
          error={
            customer ? undefined : form.errorOf("customer-advance-customer")
          }
          id="customer-advance-customer"
          label="Name"
          noun="customer"
          onPick={(option) => setCustomer(option.name)}
          onTyped={setCustomer}
          options={toPayeeSearchOptions(customers)}
          required
          value={customer}
        />
        <TextField
          id="customer-advance-customer-id"
          label="Customer ID"
          onChange={setCustomerId}
          value={customerId}
        />
        <Field>
          <FieldTitle>Status</FieldTitle>
          <p className="flex h-8 items-center">Received</p>
        </Field>
        <Field>
          <FieldTitle>Amount</FieldTitle>
          <p className="flex h-8 items-center font-semibold text-lg tabular-nums">
            {taka(total)}
          </p>
        </Field>
      </div>

      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
        <TextField
          id="customer-advance-reference"
          label="Reference No"
          onChange={setReferenceNo}
          value={referenceNo}
        />
        <DateField
          id="customer-advance-receive-date"
          label="Receive Date"
          onChange={setReceiveDate}
          value={receiveDate}
        />
        <PaymentMethodField
          choice={payment}
          id="customer-advance-payment-method"
        />
        <PaymentAccountField
          choice={payment}
          error={form.errorOf("customer-advance-deposit-account")}
          id="customer-advance-deposit-account"
          label="Deposit Account"
        />
      </div>

      <LineTable
        columns={[
          { label: "Advance Type" },
          { label: "Description" },
          { align: "right", label: "Amount", required: true },
        ]}
      >
        <LineRow number={1}>
          <LineFixed>{ADVANCE_TYPE}</LineFixed>
          <LineText
            id="customer-advance-description"
            label="Description"
            onChange={setDescription}
            placeholder="Optional"
            value={description}
          />
          <LineAmount
            error={form.errorOf("customer-advance-amount")}
            id="customer-advance-amount"
            label="Amount"
            onChange={setAmount}
            required
            value={amount}
          />
        </LineRow>
      </LineTable>

      <div className="grid gap-6 lg:grid-cols-2">
        <NotesField
          id="customer-advance-notes"
          onChange={setNotes}
          value={notes}
        />
        <AttachmentsField />
      </div>
    </DaybookWindow>
  );
}
