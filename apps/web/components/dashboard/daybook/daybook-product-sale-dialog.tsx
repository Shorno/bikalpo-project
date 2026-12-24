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
  addDaybookProductSale,
  createDaybookProductSaleId,
  type DaybookProductSalePaymentType,
} from "@/components/dashboard/daybook/daybook-product-sale-ledger";
import { useDaybookBills } from "@/components/dashboard/daybook/use-daybook-bills";
import {
  isBadAmount,
  sumAmounts,
  toAmount,
  todayValue,
  useDaybookCustomers,
  useDaybookMessage,
  useDaybookPaymentAccount,
  useDaybookRefresh,
} from "@/components/dashboard/daybook/use-daybook-form";
import { useDaybookProductSales } from "@/components/dashboard/daybook/use-daybook-product-sales";
import { orpc } from "@/utils/orpc";

type DaybookProductSaleDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
};

const PAYMENT_TYPES = [
  { label: "Cash / Bank", value: "cash" },
  { label: "Due from customer", value: "due" },
];

const newLine = () => ({
  description: "",
  id: createDaybookProductSaleId("product-sale-line"),
  productCost: "",
  productName: "",
  saleAmount: "",
});

type SaleLine = ReturnType<typeof newLine>;

export function DaybookProductSaleDialog({
  onOpenChange,
  open,
  scope,
}: DaybookProductSaleDialogProps) {
  const form = useDaybookMessage();
  const refresh = useDaybookRefresh();
  const payment = useDaybookPaymentAccount("in");
  const createSale = useMutation(
    orpc.finance.createProductSale.mutationOptions(),
  );
  const customers = buildDaybookBillPayeeOptions({
    bills: useDaybookBills(scope),
    externalPayees: useDaybookCustomers(scope),
    partyType: "customer",
    productSales: useDaybookProductSales(scope),
  });
  const [customer, setCustomer] = useState("");
  const [paymentType, setPaymentType] =
    useState<DaybookProductSalePaymentType>("cash");
  const [saleDate, setSaleDate] = useState(() => todayValue());
  const [referenceNo, setReferenceNo] = useState("");
  const [saleNo, setSaleNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<SaleLine[]>(() => [newLine()]);
  const isDue = paymentType === "due";

  const updateLine = (id: string, change: Partial<SaleLine>) =>
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...change } : line)),
    );

  const reset = () => {
    setCustomer("");
    setPaymentType("cash");
    setSaleDate(todayValue());
    setReferenceNo("");
    setSaleNo("");
    setNotes("");
    setLines([newLine()]);
    payment.reset();
  };

  const save = async (closeAfterSave: boolean) => {
    const { account } = payment;

    if (isDue && !customer) {
      return form.fail("Choose who owes this money.", "product-sale-customer");
    }
    if (!isDue && !account) {
      return form.fail(
        "Choose a payment account.",
        "product-sale-payment-account",
      );
    }
    for (const line of lines) {
      if (isBadAmount(line.saleAmount)) {
        return form.fail("Enter a number.", `${line.id}-amount`);
      }
      if (isBadAmount(line.productCost)) {
        return form.fail("Enter a number.", `${line.id}-cost`);
      }
      if (toAmount(line.productCost) > 0 && toAmount(line.saleAmount) === 0) {
        return form.fail("Enter the sales amount.", `${line.id}-amount`);
      }
    }

    const items = lines
      .filter((line) => toAmount(line.saleAmount) > 0)
      .map((line) => ({
        description: line.description.trim() || "Product Sold",
        productCost: toAmount(line.productCost),
        productName: line.productName.trim() || "Product Sold",
        saleAmount: toAmount(line.saleAmount),
      }));

    if (items.length === 0) {
      return form.fail("Enter the sales amount.", `${lines[0]?.id}-amount`);
    }

    try {
      await createSale.mutateAsync({
        customer: customer || undefined,
        items,
        notes: notes.trim() || undefined,
        paymentAccountId: isDue ? undefined : account?.id,
        paymentMethod: isDue ? undefined : payment.kind,
        paymentType,
        referenceNo: referenceNo.trim() || undefined,
        saleDate,
        saleNo: saleNo.trim() || undefined,
      });
    } catch (error) {
      return form.failFrom(error, "The sale could not be saved. Try again.");
    }

    const totalSales = items.reduce((sum, item) => sum + item.saleAmount, 0);
    const totalCost = items.reduce((sum, item) => sum + item.productCost, 0);

    addDaybookProductSale({
      createdAt: new Date().toISOString(),
      customer: customer || "Customer",
      grossProfit: totalSales - totalCost,
      id: createDaybookProductSaleId("daybook-product-sale"),
      isSynced: true,
      items: items.map((item) => ({
        ...item,
        id: createDaybookProductSaleId("saved-product-sale-line"),
      })),
      notes: notes.trim(),
      paymentAccountId: isDue ? "accounts-receivable" : (account?.id ?? ""),
      paymentAccountName: isDue ? "Accounts Receivable" : (account?.name ?? ""),
      paymentAccountType: isDue ? undefined : payment.kind,
      paymentMethod: isDue ? undefined : payment.kind,
      paymentType,
      referenceNo: referenceNo.trim(),
      saleDate,
      saleNo: saleNo.trim(),
      scope,
      totalCost,
      totalSales,
    });
    refresh();

    if (closeAfterSave) {
      toast.success("Sale saved.");
      onOpenChange(false);
      return;
    }
    reset();
    form.succeed("Sale saved.");
  };

  return (
    <DaybookWindow
      description="Record a sale and what the goods cost you."
      message={form.message}
      onEdit={form.clear}
      onOpenChange={onOpenChange}
      onSave={save}
      open={open}
      saving={createSale.isPending}
      title="Product Sale"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid items-start gap-5 md:grid-cols-3">
          <SearchField
            error={customer ? undefined : form.errorOf("product-sale-customer")}
            id="product-sale-customer"
            label="Customer"
            noun="customer"
            onPick={(option) => setCustomer(option.name)}
            onTyped={setCustomer}
            options={toPayeeSearchOptions(customers)}
            required={isDue}
            value={customer}
          />
          <ChoiceField
            id="product-sale-payment-type"
            label="Payment Type"
            onChange={(value) =>
              setPaymentType(value as DaybookProductSalePaymentType)
            }
            options={PAYMENT_TYPES}
            value={paymentType}
          />
          {isDue ? (
            <TextField
              hint="Added to what the customer owes you"
              id="product-sale-payment-account"
              label="Payment Account"
              readOnly
              value="Customer due"
            />
          ) : (
            <PaymentAccountField
              choice={payment}
              error={form.errorOf("product-sale-payment-account")}
              id="product-sale-payment-account"
            />
          )}
        </div>
        <AmountTotal value={sumAmounts(lines, (line) => line.saleAmount)} />
      </div>

      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
        <DateField
          id="product-sale-date"
          label="Sale Date"
          onChange={setSaleDate}
          value={saleDate}
        />
        {isDue ? (
          <TextField
            id="product-sale-payment-method"
            label="Payment Method"
            readOnly
            value="Due"
          />
        ) : (
          <PaymentMethodField
            choice={payment}
            id="product-sale-payment-method"
          />
        )}
        <TextField
          id="product-sale-reference"
          label="Reference No"
          onChange={setReferenceNo}
          value={referenceNo}
        />
        <TextField
          id="product-sale-no"
          label="Sale No"
          onChange={setSaleNo}
          value={saleNo}
        />
      </div>

      <LineTable
        columns={[
          { label: "Product Name" },
          { label: "Description" },
          { align: "right", label: "Sales Amount", required: true },
          { align: "right", label: "Product Cost" },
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
              placeholder="What was sold"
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
              half
              id={`${line.id}-amount`}
              label="Sales Amount"
              onChange={(saleAmount) => updateLine(line.id, { saleAmount })}
              required
              value={line.saleAmount}
            />
            <LineAmount
              error={form.errorOf(`${line.id}-cost`)}
              half
              id={`${line.id}-cost`}
              label="Product Cost"
              onChange={(productCost) => updateLine(line.id, { productCost })}
              value={line.productCost}
            />
          </LineRow>
        ))}
      </LineTable>

      <div className="grid gap-6 lg:grid-cols-2">
        <NotesField id="product-sale-notes" onChange={setNotes} value={notes} />
        <AttachmentsField />
      </div>
    </DaybookWindow>
  );
}
