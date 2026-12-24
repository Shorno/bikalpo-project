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
  ChoiceField,
  DateField,
  DaybookWindow,
  LineAmount,
  LineRow,
  LineTable,
  LineText,
  NotesField,
  PaymentAccountField,
  PaymentMethodField,
  SearchField,
  TextField,
} from "@/components/dashboard/daybook/daybook-form";
import {
  addDaybookProductPurchase,
  createDaybookProductPurchaseId,
  type DaybookProductPurchasePaymentType,
} from "@/components/dashboard/daybook/daybook-product-purchase-ledger";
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

type DaybookProductPurchaseDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
};

const PAYMENT_TYPES = [
  { label: "Cash / Bank", value: "cash" },
  { label: "Due to supplier", value: "due" },
];

const newLine = () => ({
  amount: "",
  description: "",
  id: createDaybookProductPurchaseId("product-purchase-line"),
  productName: "",
});

type PurchaseLine = ReturnType<typeof newLine>;

export function DaybookProductPurchaseDialog({
  onOpenChange,
  open,
  scope,
}: DaybookProductPurchaseDialogProps) {
  const form = useDaybookMessage();
  const refresh = useDaybookRefresh();
  const payment = useDaybookPaymentAccount("out");
  const createPurchase = useMutation(
    orpc.finance.createProductPurchase.mutationOptions(),
  );
  const suppliers = buildDaybookBillPayeeOptions({
    bills: useDaybookBills(scope),
    externalPayees: useRetailerSuppliers(scope),
    partyType: "supplier",
    productPurchases: useDaybookProductPurchases(scope),
  });
  const [supplier, setSupplier] = useState("");
  const [paymentType, setPaymentType] =
    useState<DaybookProductPurchasePaymentType>("cash");
  const [paymentDate, setPaymentDate] = useState(() => todayValue());
  const [referenceNo, setReferenceNo] = useState("");
  const [billNo, setBillNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PurchaseLine[]>(() => [newLine()]);
  const isDue = paymentType === "due";
  const total = sumAmounts(lines, (line) => line.amount);

  const updateLine = (id: string, change: Partial<PurchaseLine>) =>
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...change } : line)),
    );

  const reset = () => {
    setSupplier("");
    setPaymentType("cash");
    setPaymentDate(todayValue());
    setReferenceNo("");
    setBillNo("");
    setNotes("");
    setLines([newLine()]);
    payment.reset();
  };

  const save = async (closeAfterSave: boolean) => {
    const { account } = payment;

    if (isDue && !supplier) {
      return form.fail(
        "Choose who you owe this money.",
        "product-purchase-supplier",
      );
    }
    if (!isDue && !account) {
      return form.fail(
        "Choose a payment account.",
        "product-purchase-payment-account",
      );
    }
    const badLine = lines.find((line) => isBadAmount(line.amount));
    if (badLine) return form.fail("Enter a number.", `${badLine.id}-amount`);

    const items = lines
      .filter((line) => toAmount(line.amount) > 0)
      .map((line) => ({
        amount: toAmount(line.amount),
        description: line.description.trim() || "Product Purchased",
        productName: line.productName.trim() || "Product Purchased",
      }));

    if (items.length === 0) {
      return form.fail("Enter the amount.", `${lines[0]?.id}-amount`);
    }
    const shortfall = !isDue && account ? balanceProblem(account, total) : null;
    if (shortfall) {
      return form.fail(shortfall, "product-purchase-payment-account");
    }

    try {
      await createPurchase.mutateAsync({
        billNo: billNo.trim() || undefined,
        items,
        notes: notes.trim() || undefined,
        paymentAccountId: isDue ? undefined : account?.id,
        paymentDate,
        paymentMethod: isDue ? undefined : payment.kind,
        paymentType,
        referenceNo: referenceNo.trim() || undefined,
        supplier: supplier || undefined,
      });
    } catch (error) {
      return form.failFrom(
        error,
        "The purchase could not be saved. Try again.",
      );
    }

    addDaybookProductPurchase({
      billNo: billNo.trim(),
      createdAt: new Date().toISOString(),
      id: createDaybookProductPurchaseId("daybook-product-purchase"),
      isSynced: true,
      items: items.map((item) => ({
        ...item,
        id: createDaybookProductPurchaseId("saved-product-purchase-line"),
      })),
      notes: notes.trim(),
      paymentAccountId: isDue ? "accounts-payable" : (account?.id ?? ""),
      paymentAccountName: isDue ? "Accounts Payable" : (account?.name ?? ""),
      paymentAccountType: isDue ? undefined : payment.kind,
      paymentDate,
      paymentMethod: isDue ? undefined : payment.kind,
      paymentType,
      referenceNo: referenceNo.trim(),
      scope,
      supplier: supplier || "Supplier",
      total,
    });
    refresh();

    if (closeAfterSave) {
      toast.success("Purchase saved.");
      onOpenChange(false);
      return;
    }
    reset();
    form.succeed("Purchase saved.");
  };

  return (
    <DaybookWindow
      description="Record goods you bought, paid now or due to the supplier."
      message={form.message}
      onEdit={form.clear}
      onOpenChange={onOpenChange}
      onSave={save}
      open={open}
      saving={createPurchase.isPending}
      title="Product Purchase"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="grid items-start gap-5 md:grid-cols-3">
          <SearchField
            error={
              supplier ? undefined : form.errorOf("product-purchase-supplier")
            }
            id="product-purchase-supplier"
            label="Supplier"
            noun="supplier"
            onPick={(option) => setSupplier(option.name)}
            onTyped={setSupplier}
            options={toPayeeSearchOptions(suppliers)}
            required={isDue}
            value={supplier}
          />
          <ChoiceField
            id="product-purchase-payment-type"
            label="Payment Type"
            onChange={(value) =>
              setPaymentType(value as DaybookProductPurchasePaymentType)
            }
            options={PAYMENT_TYPES}
            value={paymentType}
          />
          {isDue ? (
            <TextField
              hint="Added to what you owe the supplier"
              id="product-purchase-payment-account"
              label="Payment Account"
              readOnly
              value="Supplier due"
            />
          ) : (
            <PaymentAccountField
              choice={payment}
              error={form.errorOf("product-purchase-payment-account")}
              id="product-purchase-payment-account"
            />
          )}
        </div>
        <AmountTotal value={total} />
      </div>

      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
        <DateField
          id="product-purchase-payment-date"
          label="Payment Date"
          onChange={setPaymentDate}
          value={paymentDate}
        />
        {isDue ? (
          <TextField
            id="product-purchase-payment-method"
            label="Payment Method"
            readOnly
            value="Due"
          />
        ) : (
          <PaymentMethodField
            choice={payment}
            id="product-purchase-payment-method"
          />
        )}
        <TextField
          id="product-purchase-reference"
          label="Reference No"
          onChange={setReferenceNo}
          value={referenceNo}
        />
        <TextField
          id="product-purchase-bill-no"
          label="Bill No"
          onChange={setBillNo}
          value={billNo}
        />
      </div>

      <LineTable
        columns={[
          { label: "Product Name" },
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
            <LineText
              id={`${line.id}-name`}
              label="Product Name"
              onChange={(productName) => updateLine(line.id, { productName })}
              placeholder="What was bought"
              value={line.productName}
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
          id="product-purchase-notes"
          onChange={setNotes}
          value={notes}
        />
        <AttachmentsField />
      </div>
    </DaybookWindow>
  );
}
