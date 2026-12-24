"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  buildDaybookBillPayeeOptions,
  toPayeeSearchOptions,
} from "@/components/dashboard/daybook/daybook-bill-payees";
import type { DaybookExpenseScope } from "@/components/dashboard/daybook/daybook-expense-ledger";
import {
  addDaybookFixedAssetPurchase,
  createDaybookFixedAssetId,
} from "@/components/dashboard/daybook/daybook-fixed-asset-ledger";
import {
  AmountTotal,
  AttachmentsField,
  DateField,
  DaybookWindow,
  LineAmount,
  LineRow,
  LineSearch,
  LineTable,
  LineText,
  NotesField,
  PaymentAccountField,
  PaymentMethodField,
  SearchField,
  TextField,
} from "@/components/dashboard/daybook/daybook-form";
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
import { useRetailerSuppliers } from "@/components/dashboard/daybook/use-retailer-suppliers";
import { orpc } from "@/utils/orpc";

type DaybookFixedAssetDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
};

const newLine = () => ({
  accountId: "",
  accountName: "",
  amount: "",
  id: createDaybookFixedAssetId("fixed-asset-line"),
  productName: "",
});

type AssetLine = ReturnType<typeof newLine>;

export function DaybookFixedAssetDialog({
  onOpenChange,
  open,
  scope,
}: DaybookFixedAssetDialogProps) {
  const form = useDaybookMessage();
  const refresh = useDaybookRefresh();
  const payment = useDaybookPaymentAccount("out");
  const assetAccounts = useQuery(
    orpc.finance.getFixedAssetAccounts.queryOptions({ input: {} }),
  );
  const createPurchase = useMutation(
    orpc.finance.createFixedAssetPurchase.mutationOptions(),
  );
  const suppliers = buildDaybookBillPayeeOptions({
    bills: useDaybookBills(scope),
    externalPayees: useRetailerSuppliers(scope),
    partyType: "supplier",
  });
  const [supplier, setSupplier] = useState("");
  const [paymentDate, setPaymentDate] = useState(() => todayValue());
  const [referenceNo, setReferenceNo] = useState("");
  const [billNo, setBillNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<AssetLine[]>(() => [newLine()]);
  const total = sumAmounts(lines, (line) => line.amount);

  const updateLine = (id: string, change: Partial<AssetLine>) =>
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...change } : line)),
    );

  const reset = () => {
    setSupplier("");
    setPaymentDate(todayValue());
    setReferenceNo("");
    setBillNo("");
    setNotes("");
    setLines([newLine()]);
    payment.reset();
  };

  const save = async (closeAfterSave: boolean) => {
    const { account } = payment;

    if (!account) {
      return form.fail(
        "Choose a payment account.",
        "fixed-asset-payment-account",
      );
    }
    for (const line of lines) {
      if (isBadAmount(line.amount)) {
        return form.fail("Enter a number.", `${line.id}-amount`);
      }
      if (toAmount(line.amount) > 0 && !line.accountName) {
        return form.fail("Choose an account.", `${line.id}-account`);
      }
    }

    const assets = lines
      .filter((line) => toAmount(line.amount) > 0)
      .map((line) => ({
        accountId: line.accountId,
        accountName: line.accountName,
        amount: toAmount(line.amount),
        productName: line.productName.trim() || `${line.accountName} Purchased`,
      }));

    if (assets.length === 0) {
      return form.fail("Enter the price.", `${lines[0]?.id}-amount`);
    }
    const shortfall = balanceProblem(account, total);
    if (shortfall) return form.fail(shortfall, "fixed-asset-payment-account");

    try {
      await createPurchase.mutateAsync({
        billNo: billNo.trim() || undefined,
        lines: assets.map((asset) => ({
          accountId: asset.accountId || undefined,
          accountName: asset.accountName,
          price: asset.amount,
          productName: asset.productName,
        })),
        notes: notes.trim() || undefined,
        paymentAccountId: account.id,
        paymentDate,
        paymentMethod: payment.kind,
        referenceNo: referenceNo.trim() || undefined,
        supplier: supplier || undefined,
      });
    } catch (error) {
      return form.failFrom(
        error,
        "The fixed asset could not be saved. Try again.",
      );
    }

    addDaybookFixedAssetPurchase({
      billNo: billNo.trim(),
      createdAt: new Date().toISOString(),
      id: createDaybookFixedAssetId("daybook-fixed-asset"),
      isSynced: true,
      lines: assets.map((asset) => ({
        ...asset,
        id: createDaybookFixedAssetId("saved-fixed-asset-line"),
      })),
      notes: notes.trim(),
      paymentAccountId: account.id,
      paymentAccountName: account.name,
      paymentAccountType: payment.kind,
      paymentDate,
      paymentMethod: payment.kind,
      referenceNo: referenceNo.trim(),
      scope,
      supplier: supplier || "Vendor",
      total,
    });
    refresh();

    if (closeAfterSave) {
      toast.success("Fixed asset saved.");
      onOpenChange(false);
      return;
    }
    reset();
    form.succeed("Fixed asset saved.");
  };

  return (
    <DaybookWindow
      description="Record furniture, equipment or anything else you bought to keep."
      message={form.message}
      onEdit={form.clear}
      onOpenChange={onOpenChange}
      onSave={save}
      open={open}
      saving={createPurchase.isPending}
      title="Fixed Asset Purchase"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="grid items-start gap-5 md:grid-cols-2">
          <SearchField
            id="fixed-asset-supplier"
            label="Supplier"
            noun="supplier"
            onPick={(option) => setSupplier(option.name)}
            onTyped={setSupplier}
            options={toPayeeSearchOptions(suppliers)}
            value={supplier}
          />
          <PaymentAccountField
            choice={payment}
            error={form.errorOf("fixed-asset-payment-account")}
            id="fixed-asset-payment-account"
          />
        </div>
        <AmountTotal value={total} />
      </div>

      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
        <DateField
          id="fixed-asset-payment-date"
          label="Payment Date"
          onChange={setPaymentDate}
          value={paymentDate}
        />
        <PaymentMethodField choice={payment} id="fixed-asset-payment-method" />
        <TextField
          id="fixed-asset-reference"
          label="Reference No"
          onChange={setReferenceNo}
          value={referenceNo}
        />
        <TextField
          id="fixed-asset-bill-no"
          label="Bill No"
          onChange={setBillNo}
          value={billNo}
        />
      </div>

      <LineTable
        columns={[
          { label: "Account Name", required: true },
          { label: "Product Name" },
          { align: "right", label: "Price", required: true },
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
                line.accountName
                  ? undefined
                  : form.errorOf(`${line.id}-account`)
              }
              id={`${line.id}-account`}
              label="Account Name"
              loading={assetAccounts.isPending}
              noun="account"
              onPick={(option) =>
                updateLine(line.id, {
                  accountId: option.id,
                  accountName: option.name,
                })
              }
              onTyped={(accountName) =>
                updateLine(line.id, { accountId: "", accountName })
              }
              options={(assetAccounts.data?.accounts ?? []).map((option) => ({
                id: String(option.id),
                name: option.name,
              }))}
              required
              value={line.accountName}
            />
            <LineText
              id={`${line.id}-name`}
              label="Product Name"
              onChange={(productName) => updateLine(line.id, { productName })}
              placeholder="What was bought"
              value={line.productName}
            />
            <LineAmount
              error={form.errorOf(`${line.id}-amount`)}
              id={`${line.id}-amount`}
              label="Price"
              onChange={(amount) => updateLine(line.id, { amount })}
              required
              value={line.amount}
            />
          </LineRow>
        ))}
      </LineTable>

      <div className="grid gap-6 lg:grid-cols-2">
        <NotesField id="fixed-asset-notes" onChange={setNotes} value={notes} />
        <AttachmentsField />
      </div>
    </DaybookWindow>
  );
}
