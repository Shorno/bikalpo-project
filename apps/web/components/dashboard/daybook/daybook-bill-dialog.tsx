"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  addDaybookBill,
  createDaybookBillId,
  type DaybookBillEntry,
} from "@/components/dashboard/daybook/daybook-bill-ledger";
import {
  buildDaybookBillPayeeOptions,
  findPayee,
  toPayeeSearchOptions,
} from "@/components/dashboard/daybook/daybook-bill-payees";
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
  PaymentAccountField,
  PaymentMethodField,
  SearchField,
  type SearchOption,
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
import {
  useConnectedSuppliers,
  useRetailerSuppliers,
} from "@/components/dashboard/daybook/use-retailer-suppliers";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

type DaybookBillDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
};

const newLine = () => ({
  accountId: "",
  accountName: "",
  id: createDaybookBillId("bill-line"),
  price: "",
  productName: "",
});

type BillLine = ReturnType<typeof newLine>;

function nextBillNo(bills: DaybookBillEntry[]) {
  const prefix = `INV-${new Date().getFullYear()}-`;
  const count = bills.filter((bill) => bill.billNo.startsWith(prefix)).length;
  return `${prefix}${String(count + 1).padStart(3, "0")}`;
}

const purchasedName = (accountName: string) => `${accountName} Purchased`;

export function DaybookBillDialog({
  onOpenChange,
  open,
  scope,
}: DaybookBillDialogProps) {
  const form = useDaybookMessage();
  const refresh = useDaybookRefresh();
  const payment = useDaybookPaymentAccount("out");
  const { data: chart, isPending: accountsLoading } = useQuery(
    orpc.finance.getChartOfAccounts.queryOptions({ input: {} }),
  );
  const postBill = useMutation(
    orpc.finance.createProductPurchase.mutationOptions(),
  );
  const savedBills = useDaybookBills(scope);
  const suppliers = buildDaybookBillPayeeOptions({
    bills: savedBills,
    externalPayees: [
      ...useRetailerSuppliers(scope),
      ...useConnectedSuppliers(scope),
    ],
    partyType: "supplier",
    productPurchases: useDaybookProductPurchases(scope),
  });
  // Only accounts that exist in Finance, each name once (client 2026-12-21).
  const accounts = useMemo<SearchOption[]>(() => {
    const options = new Map<string, SearchOption>();
    for (const account of chart?.accounts ?? []) {
      const key = account.name.trim().toLowerCase();
      if (key && !account.isPaymentAccount)
        options.set(key, { id: account.id, name: account.name });
    }
    return [...options.values()];
  }, [chart?.accounts]);
  const [supplier, setSupplier] = useState("");
  // Null until it is typed, so the suggested number can follow saved bills.
  const [typedBillNo, setTypedBillNo] = useState<string | null>(null);
  const [paymentDate, setPaymentDate] = useState(() => todayValue());
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<BillLine[]>(() => [newLine()]);
  const billNo = typedBillNo ?? nextBillNo(savedBills);
  // A payment account is required, so a bill is always paid in full.
  const total = sumAmounts(lines, (line) => line.price);

  const updateLine = (id: string, change: Partial<BillLine>) =>
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...change } : line)),
    );

  const reset = () => {
    setSupplier("");
    setTypedBillNo(null);
    setPaymentDate(todayValue());
    setReferenceNo("");
    setNotes("");
    setLines([newLine()]);
    payment.reset();
  };

  const save = async (closeAfterSave: boolean) => {
    const { account } = payment;

    if (!supplier) {
      return form.fail("Choose a supplier.", "bill-supplier");
    }
    if (!account) {
      return form.fail("Choose a payment account.", "bill-payment-account");
    }
    for (const line of lines) {
      if (isBadAmount(line.price)) {
        return form.fail("Enter a number.", `${line.id}-price`);
      }
      if (toAmount(line.price) > 0 && !line.accountName) {
        return form.fail("Choose an account.", `${line.id}-account`);
      }
    }

    const billLines = lines
      .filter((line) => toAmount(line.price) > 0)
      .map((line) => ({
        accountId: line.accountId,
        accountName: line.accountName,
        price: toAmount(line.price),
        productName: line.productName.trim() || purchasedName(line.accountName),
      }));

    if (billLines.length === 0) {
      return form.fail("Enter the price.", `${lines[0]?.id}-price`);
    }
    const shortfall = balanceProblem(account, total);
    if (shortfall) return form.fail(shortfall, "bill-payment-account");

    const savedBillNo = billNo.trim() || nextBillNo(savedBills);

    try {
      await postBill.mutateAsync({
        billNo: savedBillNo,
        items: billLines.map((line) => ({
          accountId: line.accountId,
          accountName: line.accountName,
          amount: line.price,
          description: line.productName,
          productName: line.productName,
        })),
        notes: notes.trim() || undefined,
        // The bill is paid from the chosen account, so it shows in that
        // account's history too (client 2026-12-21, item 22).
        paymentAccountId: account.id,
        paymentDate,
        paymentMethod: payment.kind,
        paymentType: "cash",
        postingSource: "bill",
        referenceNo: referenceNo.trim() || undefined,
        supplier,
      });
    } catch (error) {
      return form.failFrom(error, "The bill could not be saved. Try again.");
    }

    const payee = findPayee(suppliers, supplier);
    addDaybookBill({
      amountDue: 0,
      billNo: savedBillNo,
      createdAt: new Date().toISOString(),
      dueDate: paymentDate,
      id: createDaybookBillId("daybook-bill"),
      issueDate: paymentDate,
      lines: billLines.map((line) => ({
        ...line,
        amount: line.price,
        category: line.accountName,
        description: line.productName,
        id: createDaybookBillId("saved-bill-line"),
      })),
      notes: notes.trim(),
      partyId: payee?.id ?? `supplier-${supplier}`,
      partyName: supplier,
      partyType: "supplier",
      paymentAccountId: account.id,
      paymentAccountName: account.name,
      paymentAccountType: payment.kind,
      paymentDate,
      paymentMethod: payment.kind,
      previousBillAmount: payee?.previousBillAmount ?? 0,
      referenceNo: referenceNo.trim(),
      scope,
      subtotal: total,
      total,
      totalPaid: total,
    });
    refresh();

    if (closeAfterSave) {
      toast.success("Bill saved.");
      onOpenChange(false);
      return;
    }
    reset();
    form.succeed("Bill saved.");
  };

  return (
    <DaybookWindow
      description="Record a supplier's bill and pay it from cash or bank."
      extras={false}
      message={form.message}
      onEdit={form.clear}
      onOpenChange={onOpenChange}
      onSave={save}
      open={open}
      saving={postBill.isPending}
      title="Bill"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_200px]">
        <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
          <SearchField
            error={supplier ? undefined : form.errorOf("bill-supplier")}
            id="bill-supplier"
            label="Supplier"
            noun="supplier"
            onPick={(option) => setSupplier(option.name)}
            onTyped={setSupplier}
            options={toPayeeSearchOptions(suppliers)}
            required
            value={supplier}
          />
          <TextField
            id="bill-no"
            label="Bill No"
            onChange={setTypedBillNo}
            value={billNo}
          />
          <DateField
            id="bill-payment-date"
            label="Payment Date"
            onChange={setPaymentDate}
            value={paymentDate}
          />
          <TextField
            id="bill-reference"
            label="Reference No"
            onChange={setReferenceNo}
            value={referenceNo}
          />
          <PaymentMethodField choice={payment} id="bill-payment-method" />
          <PaymentAccountField
            choice={payment}
            error={form.errorOf("bill-payment-account")}
            id="bill-payment-account"
          />
        </div>
        <AmountTotal value={total} />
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
              loading={accountsLoading}
              noun="account"
              onPick={(option) =>
                updateLine(line.id, {
                  accountId: option.id,
                  accountName: option.name,
                  // Follows the account until something else is typed.
                  productName:
                    line.productName.trim() &&
                    line.productName !== purchasedName(line.accountName)
                      ? line.productName
                      : purchasedName(option.name),
                })
              }
              options={accounts}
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
              error={form.errorOf(`${line.id}-price`)}
              id={`${line.id}-price`}
              label="Price"
              onChange={(price) => updateLine(line.id, { price })}
              required
              value={line.price}
            />
          </LineRow>
        ))}
      </LineTable>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <NotesField id="bill-notes" onChange={setNotes} value={notes} />
        <dl className="grid content-start gap-2 text-sm">
          <SummaryLine label="Subtotal" value={total} />
          <SummaryLine label="Total" value={total} />
          <SummaryLine label="Total Paid" value={total} />
          <SummaryLine label="Amount Due" strong value={0} />
        </dl>
      </div>
    </DaybookWindow>
  );
}

function SummaryLine({
  label,
  strong,
  value,
}: {
  label: string;
  strong?: boolean;
  value: number;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4",
        strong ? "border-t pt-2 font-semibold" : "text-muted-foreground",
      )}
    >
      <dt>{label}</dt>
      <dd className={cn("tabular-nums", !strong && "text-foreground")}>
        {taka(value)}
      </dd>
    </div>
  );
}
