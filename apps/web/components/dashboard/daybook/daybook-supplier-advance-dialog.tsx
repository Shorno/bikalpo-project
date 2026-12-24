"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  buildDaybookBillPayeeOptions,
  toPayeeSearchOptions,
} from "@/components/dashboard/daybook/daybook-bill-payees";
import type { DaybookExpenseScope } from "@/components/dashboard/daybook/daybook-expense-ledger";
import {
  AmountTotal,
  AttachmentsField,
  DateField,
  DaybookWindow,
  LineAmount,
  LineFixed,
  LineRow,
  LineTable,
  NotesField,
  PaymentAccountField,
  PaymentMethodField,
  SearchField,
  TextField,
} from "@/components/dashboard/daybook/daybook-form";
import {
  addDaybookSupplierAdvance,
  createDaybookSupplierAdvanceId,
} from "@/components/dashboard/daybook/daybook-supplier-advance-ledger";
import { useDaybookBills } from "@/components/dashboard/daybook/use-daybook-bills";
import {
  balanceProblem,
  isBadAmount,
  toAmount,
  todayValue,
  useDaybookMessage,
  useDaybookPaymentAccount,
  useDaybookRefresh,
} from "@/components/dashboard/daybook/use-daybook-form";
import { useDaybookProductPurchases } from "@/components/dashboard/daybook/use-daybook-product-purchases";
import { useRetailerSuppliers } from "@/components/dashboard/daybook/use-retailer-suppliers";
import { orpc } from "@/utils/orpc";

type DaybookSupplierAdvanceDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
};

export function DaybookSupplierAdvanceDialog({
  onOpenChange,
  open,
  scope,
}: DaybookSupplierAdvanceDialogProps) {
  const form = useDaybookMessage();
  const refresh = useDaybookRefresh();
  const payment = useDaybookPaymentAccount("out");
  const createAdvance = useMutation(
    orpc.finance.createSupplierAdvancePayment.mutationOptions(),
  );
  const suppliers = buildDaybookBillPayeeOptions({
    bills: useDaybookBills(scope),
    externalPayees: useRetailerSuppliers(scope),
    partyType: "supplier",
    productPurchases: useDaybookProductPurchases(scope),
  });
  const [supplier, setSupplier] = useState("");
  const [paymentDate, setPaymentDate] = useState(() => todayValue());
  const [referenceNo, setReferenceNo] = useState("");
  const [advanceNo, setAdvanceNo] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const total = toAmount(amount);

  const reset = () => {
    setSupplier("");
    setPaymentDate(todayValue());
    setReferenceNo("");
    setAdvanceNo("");
    setAmount("");
    setNotes("");
    payment.reset();
  };

  const save = async (closeAfterSave: boolean) => {
    const { account } = payment;

    if (!supplier) {
      return form.fail("Choose a supplier.", "supplier-advance-supplier");
    }
    if (!account) {
      return form.fail(
        "Choose a payment account.",
        "supplier-advance-payment-account",
      );
    }
    if (isBadAmount(amount)) {
      return form.fail("Enter a number.", "supplier-advance-amount");
    }
    if (total <= 0) {
      return form.fail("Enter the amount.", "supplier-advance-amount");
    }
    const shortfall = balanceProblem(account, total);
    if (shortfall) {
      return form.fail(shortfall, "supplier-advance-payment-account");
    }

    try {
      await createAdvance.mutateAsync({
        advanceNo: advanceNo.trim() || undefined,
        amount: total,
        notes: notes.trim() || undefined,
        paymentAccountId: account.id,
        paymentDate,
        paymentMethod: payment.kind,
        referenceNo: referenceNo.trim() || undefined,
        supplier,
      });
    } catch (error) {
      return form.failFrom(error, "The advance could not be saved. Try again.");
    }

    addDaybookSupplierAdvance({
      advanceNo: advanceNo.trim(),
      amount: total,
      createdAt: new Date().toISOString(),
      id: createDaybookSupplierAdvanceId("daybook-supplier-advance"),
      isSynced: true,
      notes: notes.trim(),
      paymentAccountId: account.id,
      paymentAccountName: account.name,
      paymentAccountType: payment.kind,
      paymentDate,
      paymentMethod: payment.kind,
      referenceNo: referenceNo.trim(),
      scope,
      supplier,
    });
    refresh();

    if (closeAfterSave) {
      toast.success("Supplier advance saved.");
      onOpenChange(false);
      return;
    }
    reset();
    form.succeed("Supplier advance saved.");
  };

  return (
    <DaybookWindow
      description="Record money paid to a supplier before the bill."
      message={form.message}
      onEdit={form.clear}
      onOpenChange={onOpenChange}
      onSave={save}
      open={open}
      saving={createAdvance.isPending}
      title="Supplier Advance Payment"
      width="medium"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="grid items-start gap-5 md:grid-cols-2">
          <SearchField
            error={
              supplier ? undefined : form.errorOf("supplier-advance-supplier")
            }
            id="supplier-advance-supplier"
            label="Supplier"
            noun="supplier"
            onPick={(option) => setSupplier(option.name)}
            onTyped={setSupplier}
            options={toPayeeSearchOptions(suppliers)}
            required
            value={supplier}
          />
          <PaymentAccountField
            choice={payment}
            error={form.errorOf("supplier-advance-payment-account")}
            id="supplier-advance-payment-account"
          />
        </div>
        <AmountTotal value={total} />
      </div>

      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
        <DateField
          id="supplier-advance-payment-date"
          label="Payment Date"
          onChange={setPaymentDate}
          value={paymentDate}
        />
        <PaymentMethodField
          choice={payment}
          id="supplier-advance-payment-method"
        />
        <TextField
          id="supplier-advance-reference"
          label="Reference No"
          onChange={setReferenceNo}
          value={referenceNo}
        />
        <TextField
          id="supplier-advance-number"
          label="Advance No"
          onChange={setAdvanceNo}
          value={advanceNo}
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
          <LineFixed>Supplier Advance</LineFixed>
          <LineFixed>
            <span className="text-muted-foreground">
              Paid before the bill arrives
            </span>
          </LineFixed>
          <LineAmount
            error={form.errorOf("supplier-advance-amount")}
            id="supplier-advance-amount"
            label="Amount"
            onChange={setAmount}
            required
            value={amount}
          />
        </LineRow>
      </LineTable>

      <div className="grid gap-6 lg:grid-cols-2">
        <NotesField
          id="supplier-advance-notes"
          onChange={setNotes}
          value={notes}
        />
        <AttachmentsField />
      </div>
    </DaybookWindow>
  );
}
