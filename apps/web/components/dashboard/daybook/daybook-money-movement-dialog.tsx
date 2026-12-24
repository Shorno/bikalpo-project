"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { XIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  buildDaybookBillPayeeOptions,
  type DaybookBillPayeeOption,
  toPayeeSearchOptions,
} from "@/components/dashboard/daybook/daybook-bill-payees";
import type { DaybookExpenseScope } from "@/components/dashboard/daybook/daybook-expense-ledger";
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
import { taka } from "@/components/dashboard/daybook/daybook-notifications";
import { useDaybookBills } from "@/components/dashboard/daybook/use-daybook-bills";
import { useDaybookCustomerAdvances } from "@/components/dashboard/daybook/use-daybook-customer-advances";
import {
  balanceProblem,
  isBadAmount,
  newLineId,
  sumAmounts,
  toAmount,
  todayValue,
  useDaybookCustomers,
  useDaybookMessage,
  useDaybookPaymentAccount,
  useDaybookRefresh,
} from "@/components/dashboard/daybook/use-daybook-form";
import { useDaybookProductPurchases } from "@/components/dashboard/daybook/use-daybook-product-purchases";
import { useDaybookProductSales } from "@/components/dashboard/daybook/use-daybook-product-sales";
import { useDaybookSupplierAdvances } from "@/components/dashboard/daybook/use-daybook-supplier-advances";
import { useRetailerSuppliers } from "@/components/dashboard/daybook/use-retailer-suppliers";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

type MoneyMovementType = "money_in" | "money_out";

type DaybookMoneyMovementDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
  type: MoneyMovementType;
};

type AccountOption = {
  accountType: "ASSET" | "COGS" | "EQUITY" | "EXPENSE" | "INCOME" | "LIABILITY";
  amount: number;
  categoryId: string;
  categoryName: string;
  id: string;
  name: string;
};

type PartyActivity = {
  amount: number;
  date: string;
  id: string;
  label: string;
  reference: string;
  type: "advance" | "bill";
};

type PartyFinancialSummary = {
  activities: PartyActivity[];
  customerAdvance: number;
  previousBill: number;
  supplierAdvance: number;
};

const TEXT = {
  money_in: {
    account: "Deposit Account",
    date: "Receive Date",
    description: "Record money that came into cash or bank.",
    number: "MIN",
    party: "Received From",
    title: "Money In",
  },
  money_out: {
    account: "Payment Account",
    date: "Payment Date",
    description: "Record money that went out of cash or bank.",
    number: "MOUT",
    party: "Paid To",
    title: "Money Out",
  },
};

const newLine = () => ({
  accountId: "",
  accountName: "",
  amount: "",
  description: "",
  id: newLineId("money-line"),
});

type MoneyLine = ReturnType<typeof newLine>;

const newMovementNo = (type: MoneyMovementType) =>
  `${TEXT[type].number}-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;

function normalizePartyName(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function DaybookMoneyMovementDialog({
  onOpenChange,
  open,
  scope,
  type,
}: DaybookMoneyMovementDialogProps) {
  const text = TEXT[type];
  const form = useDaybookMessage();
  const refresh = useDaybookRefresh();
  const payment = useDaybookPaymentAccount(type === "money_in" ? "in" : "out");
  const { data: chartAccountsData, isPending: accountsLoading } = useQuery(
    orpc.finance.getChartOfAccounts.queryOptions({ input: {} }),
  );
  const createMovement = useMutation(
    orpc.finance.createMoneyMovement.mutationOptions(),
  );
  const savedBills = useDaybookBills(scope);
  const savedCustomerAdvances = useDaybookCustomerAdvances(scope);
  const savedProductPurchases = useDaybookProductPurchases(scope);
  const savedProductSales = useDaybookProductSales(scope);
  const savedSupplierAdvances = useDaybookSupplierAdvances(scope);
  const retailerSuppliers = useRetailerSuppliers(scope);
  const customers = useDaybookCustomers(scope);
  const categoryById = useMemo(
    () =>
      new Map(
        (chartAccountsData?.categories ?? []).map((category) => [
          category.id,
          category.name,
        ]),
      ),
    [chartAccountsData?.categories],
  );
  const accountOptions = useMemo<AccountOption[]>(() => {
    const uniqueAccounts = new Map<string, AccountOption>();

    for (const account of chartAccountsData?.accounts ?? []) {
      if (
        (type === "money_in" &&
          (account.accountType === "EXPENSE" ||
            account.accountType === "COGS")) ||
        (type === "money_out" && account.accountType === "INCOME") ||
        // A bank transfer names the bank, not the banks' total.
        (account.isMoneyParent &&
          (type === "money_out" || account.ownAmount === 0))
      ) {
        continue;
      }

      const option = {
        accountType: account.accountType,
        amount: account.amount,
        categoryId: account.categoryId,
        categoryName: categoryById.get(account.categoryId) ?? "Account",
        id: account.id,
        name: account.name,
      };
      const key = [
        option.accountType,
        option.categoryId,
        option.categoryName.trim().toLowerCase(),
        option.name.trim().toLowerCase(),
      ].join("|");
      const existingOption = uniqueAccounts.get(key);

      if (
        !existingOption ||
        Math.abs(option.amount) > Math.abs(existingOption.amount)
      ) {
        uniqueAccounts.set(key, option);
      }
    }

    return Array.from(uniqueAccounts.values()).toSorted((first, second) =>
      first.name.localeCompare(second.name),
    );
  }, [categoryById, chartAccountsData?.accounts, type]);
  const supplierOptions = buildDaybookBillPayeeOptions({
    bills: savedBills,
    externalPayees: retailerSuppliers,
    partyType: "supplier",
    productPurchases: savedProductPurchases,
    productSales: savedProductSales,
  });
  const customerOptions = buildDaybookBillPayeeOptions({
    bills: savedBills,
    externalPayees: customers,
    partyType: "customer",
    productPurchases: savedProductPurchases,
    productSales: savedProductSales,
  });
  const partyOptions = [...supplierOptions, ...customerOptions];
  const partySearchOptions = toPayeeSearchOptions(partyOptions).map(
    (option) => {
      const kind = supplierOptions.some((party) => party.id === option.id)
        ? "Supplier"
        : "Customer";
      return {
        ...option,
        detail: option.detail ? `${kind} · ${option.detail}` : kind,
      };
    },
  );
  const [partyName, setPartyName] = useState("");
  const [selectedPartyId, setSelectedPartyId] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [movementNo, setMovementNo] = useState(() => newMovementNo(type));
  const [paymentDate, setPaymentDate] = useState(() => todayValue());
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<MoneyLine[]>(() => [newLine()]);
  const total = sumAmounts(lines, (line) => line.amount);
  const selectedParty = partyOptions.find(
    (option) => option.id === selectedPartyId,
  );
  const partyFinancialSummary = ((): PartyFinancialSummary | null => {
    if (!selectedParty) {
      return null;
    }

    const selectedName = normalizePartyName(selectedParty.name);
    const matchingBills = savedBills.filter(
      (bill) =>
        bill.partyType === selectedParty.partyType &&
        normalizePartyName(bill.partyName) === selectedName,
    );
    const matchingSupplierAdvances = savedSupplierAdvances.filter(
      (advance) => normalizePartyName(advance.supplier) === selectedName,
    );
    const matchingCustomerAdvances = savedCustomerAdvances.filter(
      (advance) => normalizePartyName(advance.customer) === selectedName,
    );
    const matchingPurchases =
      selectedParty.partyType === "supplier"
        ? savedProductPurchases.filter(
            (purchase) =>
              purchase.paymentType === "due" &&
              normalizePartyName(purchase.supplier) === selectedName,
          )
        : [];
    const matchingSales =
      selectedParty.partyType === "customer"
        ? savedProductSales.filter(
            (sale) =>
              sale.paymentType === "due" &&
              normalizePartyName(sale.customer) === selectedName,
          )
        : [];
    const activities: PartyActivity[] = [
      ...matchingBills
        .filter((bill) => bill.amountDue > 0)
        .map((bill) => ({
          amount: bill.amountDue,
          date: bill.createdAt || bill.issueDate,
          id: `bill-${bill.id}`,
          label: bill.billNo || "Previous bill",
          reference: bill.referenceNo || bill.dueDate,
          type: "bill" as const,
        })),
      ...matchingPurchases.map((purchase) => ({
        amount: purchase.total,
        date: purchase.createdAt || purchase.paymentDate,
        id: `purchase-${purchase.id}`,
        label: purchase.billNo || "Purchase due",
        reference: purchase.referenceNo || "Product purchase",
        type: "bill" as const,
      })),
      ...matchingSales.map((sale) => ({
        amount: sale.totalSales,
        date: sale.createdAt || sale.saleDate,
        id: `sale-${sale.id}`,
        label: sale.saleNo || "Sales invoice",
        reference: sale.referenceNo || "Product sale",
        type: "bill" as const,
      })),
      ...matchingSupplierAdvances.map((advance) => ({
        amount: advance.amount,
        date: advance.createdAt || advance.paymentDate,
        id: `supplier-advance-${advance.id}`,
        label: "Supplier advance",
        reference: advance.referenceNo || advance.advanceNo,
        type: "advance" as const,
      })),
      ...matchingCustomerAdvances.map((advance) => ({
        amount: advance.amount,
        date: advance.createdAt || advance.receiveDate,
        id: `customer-advance-${advance.id}`,
        label: "Customer advance",
        reference: advance.referenceNo || advance.customerId,
        type: "advance" as const,
      })),
    ]
      .toSorted(
        (first, second) =>
          new Date(second.date).getTime() - new Date(first.date).getTime(),
      )
      .slice(0, 8);

    return {
      activities,
      customerAdvance: matchingCustomerAdvances.reduce(
        (sum, advance) => sum + advance.amount,
        0,
      ),
      previousBill: selectedParty.previousBillAmount,
      supplierAdvance: matchingSupplierAdvances.reduce(
        (sum, advance) => sum + advance.amount,
        0,
      ),
    };
  })();

  const updateLine = (id: string, change: Partial<MoneyLine>) =>
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...change } : line)),
    );

  const reset = () => {
    setPartyName("");
    setSelectedPartyId("");
    setPanelOpen(false);
    setMovementNo(newMovementNo(type));
    setPaymentDate(todayValue());
    setReferenceNo("");
    setNotes("");
    setLines([newLine()]);
    payment.reset();
  };

  const save = async (closeAfterSave: boolean) => {
    const { account } = payment;

    if (!account) {
      return form.fail("Choose an account.", "money-movement-account");
    }
    for (const line of lines) {
      if (isBadAmount(line.amount)) {
        return form.fail("Enter a number.", `${line.id}-amount`);
      }
      if (toAmount(line.amount) > 0 && !line.accountId) {
        return form.fail("Choose an account.", `${line.id}-account`);
      }
    }

    const movementLines = lines
      .filter((line) => toAmount(line.amount) > 0)
      .map((line) => ({
        accountId: line.accountId,
        accountName: line.accountName,
        amount: toAmount(line.amount),
        description: line.description.trim() || line.accountName,
      }));

    if (movementLines.length === 0) {
      return form.fail("Enter the amount.", `${lines[0]?.id}-amount`);
    }
    const shortfall =
      type === "money_out" ? balanceProblem(account, total) : null;
    if (shortfall) return form.fail(shortfall, "money-movement-account");

    try {
      await createMovement.mutateAsync({
        lines: movementLines,
        movementNo: movementNo.trim() || undefined,
        notes: notes.trim() || undefined,
        partyName: partyName || undefined,
        paymentAccountId: account.id,
        paymentDate,
        paymentMethod: payment.kind,
        referenceNo: referenceNo.trim() || undefined,
        type,
      });
    } catch (error) {
      return form.failFrom(
        error,
        `${text.title} could not be saved. Try again.`,
      );
    }
    refresh();

    if (closeAfterSave) {
      toast.success(`${text.title} saved.`);
      onOpenChange(false);
      return;
    }
    reset();
    form.succeed(`${text.title} saved.`);
  };

  return (
    <DaybookWindow
      aside={
        panelOpen && selectedParty && partyFinancialSummary ? (
          <PartyFinancialPanel
            onClose={() => setPanelOpen(false)}
            party={selectedParty}
            summary={partyFinancialSummary}
          />
        ) : null
      }
      description={text.description}
      message={form.message}
      onEdit={form.clear}
      onOpenChange={onOpenChange}
      onSave={save}
      open={open}
      saving={createMovement.isPending}
      title={text.title}
      width="full"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_200px]">
        <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
          <SearchField
            hint={
              selectedParty && !panelOpen ? (
                <Button
                  className="h-auto p-0 max-md:min-h-6"
                  onClick={() => setPanelOpen(true)}
                  type="button"
                  variant="link"
                >
                  See dues and advances
                </Button>
              ) : undefined
            }
            id="money-movement-party"
            label={text.party}
            noun="name"
            onPick={(option) => {
              setPartyName(option.name);
              setSelectedPartyId(option.id);
              // Beside the form on desktop. On a phone it would cover the
              // form, so there it opens from the link under the field.
              setPanelOpen(window.matchMedia("(min-width: 1024px)").matches);
            }}
            onTyped={(name) => {
              setPartyName(name);
              setSelectedPartyId("");
              setPanelOpen(false);
            }}
            options={partySearchOptions}
            value={partyName}
          />
          <TextField
            id="money-movement-no"
            label={`${text.title} No`}
            onChange={setMovementNo}
            value={movementNo}
          />
          <DateField
            id="money-movement-date"
            label={text.date}
            onChange={setPaymentDate}
            value={paymentDate}
          />
          <TextField
            id="money-movement-reference"
            label="Reference No"
            onChange={setReferenceNo}
            value={referenceNo}
          />
          <PaymentMethodField choice={payment} id="money-movement-method" />
          <PaymentAccountField
            choice={payment}
            error={form.errorOf("money-movement-account")}
            id="money-movement-account"
            label={text.account}
          />
        </div>
        <AmountTotal value={total} />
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
              noun="account"
              onPick={(option) =>
                updateLine(line.id, {
                  accountId: option.id,
                  accountName: option.name,
                })
              }
              options={accountOptions}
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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <NotesField
          id="money-movement-notes"
          onChange={setNotes}
          value={notes}
        />
        <AttachmentsField />
      </div>
    </DaybookWindow>
  );
}

/** What this person owes or paid ahead, beside the entry. */
function PartyFinancialPanel({
  onClose,
  party,
  summary,
}: {
  onClose: () => void;
  party: DaybookBillPayeeOption;
  summary: PartyFinancialSummary;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const isSupplier = party.partyType === "supplier";
  const balances = [
    { label: "Previous Bills", value: summary.previousBill },
    { label: "Supplier Advance", value: summary.supplierAdvance },
    { label: "Customer Advance", value: summary.customerAdvance },
  ];

  // On a phone the panel lies over the form, so the keyboard goes with it.
  useEffect(() => {
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      closeButton.current?.focus();
    }
  }, []);

  return (
    <aside
      aria-label={`Dues and advances of ${party.name}`}
      className="flex min-h-0 flex-col border-l bg-popover max-lg:absolute max-lg:inset-0 max-lg:border-l-0 lg:w-[420px]"
    >
      <div className="flex items-center gap-3 border-b p-4">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-base">{party.name}</h3>
          <p className="truncate text-muted-foreground text-sm">
            {isSupplier ? "Supplier" : "Customer"}
            {/^(supplier|customer)( due)?$/i.test(party.subtitle)
              ? null
              : ` · ${party.subtitle}`}
          </p>
        </div>
        <Button
          aria-label="Close dues and advances"
          className="max-md:size-10"
          onClick={onClose}
          ref={closeButton}
          size="icon"
          type="button"
          variant="ghost"
        >
          <XIcon />
        </Button>
      </div>

      <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto p-4">
        <dl className="divide-y text-sm">
          {balances.map((balance) => (
            <div
              className="flex items-center justify-between gap-4 py-2.5"
              key={balance.label}
            >
              <dt className="text-muted-foreground">{balance.label}</dt>
              <dd
                className={cn(
                  "font-semibold tabular-nums",
                  balance.label === "Previous Bills" &&
                    balance.value > 0 &&
                    "text-amber-700",
                )}
              >
                {taka(balance.value)}
              </dd>
            </div>
          ))}
        </dl>

        <section>
          <h4 className="font-semibold text-sm">Recent Activity</h4>
          {summary.activities.length > 0 ? (
            <ul className="mt-1 divide-y text-sm">
              {summary.activities.map((activity) => (
                <li className="grid gap-0.5 py-3" key={activity.id}>
                  <div className="flex justify-between gap-3">
                    <span className="truncate font-medium">
                      {activity.label}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {taka(activity.amount)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 text-muted-foreground text-xs">
                    <span className="truncate">
                      {activity.reference || "No reference"}
                    </span>
                    <span className="shrink-0">
                      {formatPartyActivityDate(activity.date)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-muted-foreground text-sm">
              Nothing recorded yet.
            </p>
          )}
        </section>
      </div>
    </aside>
  );
}

function formatPartyActivityDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value || "No date";
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}
