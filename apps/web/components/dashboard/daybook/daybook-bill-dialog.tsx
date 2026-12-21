"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarIcon,
  ChevronsUpDownIcon,
  FileTextIcon,
  PlusIcon,
  SaveIcon,
  Share2Icon,
  Trash2Icon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  addDaybookBill,
  createDaybookBillId,
  type DaybookBillEntry,
  type DaybookBillLine,
} from "@/components/dashboard/daybook/daybook-bill-ledger";
import {
  buildDaybookBillPayeeOptions,
  filterDaybookBillPayees,
} from "@/components/dashboard/daybook/daybook-bill-payees";
import {
  DAYBOOK_PAYMENT_ACCOUNTS,
  type DaybookExpenseScope,
  type DaybookPaymentAccountType,
} from "@/components/dashboard/daybook/daybook-expense-ledger";
import { useDaybookBills } from "@/components/dashboard/daybook/use-daybook-bills";
import { useDaybookProductPurchases } from "@/components/dashboard/daybook/use-daybook-product-purchases";
import {
  useConnectedSuppliers,
  useRetailerSuppliers,
} from "@/components/dashboard/daybook/use-retailer-suppliers";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

type DaybookBillDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: DaybookExpenseScope;
};

type DraftBillLine = {
  accountId: string;
  accountName: string;
  id: string;
  price: string;
  productName: string;
};

type BillAccountOption = {
  id: string;
  name: string;
};

const PAYMENT_METHODS = ["Cash", "Bank"] as const;

type PaymentMethodLabel = (typeof PAYMENT_METHODS)[number];

function paymentTypeToMethod(
  type?: DaybookPaymentAccountType,
): PaymentMethodLabel {
  return type === "bank" ? "Bank" : "Cash";
}

function methodToPaymentType(
  method: PaymentMethodLabel,
): DaybookPaymentAccountType {
  return method === "Bank" ? "bank" : "cash";
}

function dateValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

function money(value: number) {
  return `Tk${value.toLocaleString("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  })}`;
}

function toAmount(value: string) {
  const parsed = Number.parseFloat(value.replace(/,/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function createDefaultBillNo(existingBills: DaybookBillEntry[] = []) {
  const year = new Date().getFullYear();
  const nextNumber =
    existingBills.filter((bill) => bill.billNo.startsWith(`INV-${year}-`))
      .length + 1;

  return `INV-${year}-${String(nextNumber).padStart(3, "0")}`;
}

function createDraftLine(): DraftBillLine {
  return {
    accountId: "",
    accountName: "",
    id: createDaybookBillId("bill-line"),
    price: "",
    productName: "",
  };
}

export function DaybookBillDialog({
  onOpenChange,
  open,
  scope,
}: DaybookBillDialogProps) {
  const queryClient = useQueryClient();
  const { data: paymentAccountsData } = useQuery(
    orpc.finance.getPaymentAccounts.queryOptions({ input: {} }),
  );
  const { data: chartAccountsData, isLoading: accountsLoading } = useQuery(
    orpc.finance.getChartOfAccounts.queryOptions({ input: {} }),
  );
  const savedBills = useDaybookBills(scope);
  const savedProductPurchases = useDaybookProductPurchases(scope);
  const retailerSuppliers = useRetailerSuppliers(scope);
  const connectedSuppliers = useConnectedSuppliers(scope);
  const recordSupplierBillMutation = useMutation({
    mutationFn: async (input: {
      amount: number;
      billNo?: string;
      referenceNo?: string;
      supplierId: number;
    }) => {
      if (scope === "warehouse") {
        const result = await orpc.warehouse.recordSupplierBill.call(input);

        return {
          currentPayable: result.currentPayable,
          supplierId: result.supplierId,
        };
      }

      const result = await orpc.shopOwner.recordSupplierBill.call(input);

      return {
        currentPayable: result.payable,
        supplierId: input.supplierId,
      };
    },
  });
  const postBillMutation = useMutation({
    mutationFn: (input: {
      billNo?: string;
      items: Array<{
        accountId?: string;
        accountName: string;
        amount: number;
        description: string;
        productName: string;
      }>;
      notes?: string;
      paymentAccountId: string;
      paymentDate: string;
      paymentMethod: DaybookPaymentAccountType;
      referenceNo?: string;
      supplier: string;
    }) =>
      orpc.finance.createProductPurchase.call({
        billNo: input.billNo,
        items: input.items,
        notes: input.notes,
        // The bill is paid from the chosen account, so it shows in that
        // account's history too (client 2026-12-21, item 22).
        paymentAccountId: input.paymentAccountId,
        paymentDate: input.paymentDate,
        paymentMethod: input.paymentMethod,
        paymentType: "cash",
        postingSource: "bill",
        referenceNo: input.referenceNo,
        supplier: input.supplier,
      }),
  });
  const paymentAccounts = useMemo(
    () =>
      paymentAccountsData?.paymentAccounts?.length
        ? paymentAccountsData.paymentAccounts
        : DAYBOOK_PAYMENT_ACCOUNTS,
    [paymentAccountsData],
  );
  const billAccounts = useMemo(() => {
    const options = new Map<string, BillAccountOption>();

    for (const account of chartAccountsData?.accounts ?? []) {
      if (!account.name.trim()) {
        continue;
      }

      options.set(account.name.trim().toLowerCase(), {
        id: account.id,
        name: account.name,
      });
    }

    return Array.from(options.values());
  }, [chartAccountsData?.accounts]);
  const [supplierName, setSupplierName] = useState("");
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [supplierFocused, setSupplierFocused] = useState(false);
  const [billNo, setBillNo] = useState("");
  const [paymentDate, setPaymentDate] = useState(dateValue);
  const [referenceNo, setReferenceNo] = useState("");
  const [paymentAccountId, setPaymentAccountId] = useState(
    paymentAccounts[0]?.id ?? DAYBOOK_PAYMENT_ACCOUNTS[0]?.id ?? "",
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodLabel>(
    PAYMENT_METHODS[0] ?? "Cash",
  );
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [lines, setLines] = useState<DraftBillLine[]>(() => [
    createDraftLine(),
  ]);
  const supplierOptions = useMemo(
    () =>
      buildDaybookBillPayeeOptions({
        bills: savedBills,
        externalPayees: [...retailerSuppliers, ...connectedSuppliers],
        partyType: "supplier",
        productPurchases: savedProductPurchases,
      }),
    [connectedSuppliers, retailerSuppliers, savedBills, savedProductPurchases],
  );
  const filteredSuppliers = useMemo(
    () => filterDaybookBillPayees(supplierOptions, supplierName).slice(0, 50),
    [supplierName, supplierOptions],
  );
  const selectedSupplier = useMemo(
    () => supplierOptions.find((option) => option.id === selectedSupplierId),
    [selectedSupplierId, supplierOptions],
  );
  const matchingSupplier = useMemo(
    () =>
      supplierOptions.find(
        (option) =>
          option.name.trim().toLowerCase() ===
          supplierName.trim().toLowerCase(),
      ),
    [supplierName, supplierOptions],
  );
  const activeSupplier = selectedSupplier ?? matchingSupplier;
  const previousBillAmount = activeSupplier?.previousBillAmount ?? 0;
  const activeRetailerSupplier = useMemo(
    () =>
      retailerSuppliers.find(
        (supplier) =>
          supplier.name.trim().toLowerCase() ===
          supplierName.trim().toLowerCase(),
      ),
    [retailerSuppliers, supplierName],
  );
  const selectedPaymentAccount = useMemo(
    () =>
      paymentAccounts.find((account) => account.id === paymentAccountId) ??
      paymentAccounts[0] ??
      DAYBOOK_PAYMENT_ACCOUNTS[0],
    [paymentAccountId, paymentAccounts],
  );
  const subtotal = useMemo(
    () => lines.reduce((sum, line) => sum + toAmount(line.price), 0),
    [lines],
  );
  // A payment account is required, so a bill is always paid in full.
  const totalPaid = subtotal;
  const amountDue = Math.max(subtotal - totalPaid, 0);

  useEffect(() => {
    if (
      paymentAccounts.length > 0 &&
      !paymentAccounts.some((account) => account.id === paymentAccountId)
    ) {
      setPaymentAccountId(paymentAccounts[0]?.id ?? "");
    }
  }, [paymentAccountId, paymentAccounts]);

  useEffect(() => {
    const nextPaymentMethod = paymentTypeToMethod(selectedPaymentAccount?.type);
    setPaymentMethod((currentPaymentMethod) =>
      currentPaymentMethod === nextPaymentMethod
        ? currentPaymentMethod
        : nextPaymentMethod,
    );
  }, [selectedPaymentAccount?.type]);

  useEffect(() => {
    if (open && !billNo.trim()) {
      setBillNo(createDefaultBillNo(savedBills));
    }
  }, [billNo, open, savedBills]);

  const updateLine = (
    lineId: string,
    field: keyof Omit<DraftBillLine, "id">,
    value: string,
  ) => {
    setLines((currentLines) =>
      currentLines.map((line) =>
        line.id === lineId ? { ...line, [field]: value } : line,
      ),
    );
  };

  const updateAccount = (lineId: string, accountName: string) => {
    const account = billAccounts.find((option) => option.name === accountName);

    setLines((currentLines) =>
      currentLines.map((line) => {
        if (line.id !== lineId) {
          return line;
        }

        const defaultProductName = `${line.accountName} Purchased`;

        return {
          ...line,
          accountId: account?.id ?? "",
          accountName,
          productName:
            line.productName.trim() && line.productName !== defaultProductName
              ? line.productName
              : `${accountName} Purchased`,
        };
      }),
    );
  };

  const changePaymentMethod = (method: PaymentMethodLabel) => {
    setPaymentMethod(method);
    const matchingAccount = paymentAccounts.find(
      (account) => account.type === methodToPaymentType(method),
    );

    if (matchingAccount) {
      setPaymentAccountId(matchingAccount.id);
    }
  };

  const addLine = () =>
    setLines((currentLines) => [...currentLines, createDraftLine()]);

  const clearLines = () => setLines([createDraftLine()]);

  const removeLine = (lineId: string) => {
    setLines((currentLines) =>
      currentLines.length === 1
        ? [createDraftLine()]
        : currentLines.filter((line) => line.id !== lineId),
    );
  };

  const buildBillLines = (): DaybookBillLine[] => {
    const billLines: DaybookBillLine[] = [];

    for (const line of lines) {
      const price = toAmount(line.price);

      if (price <= 0) {
        continue;
      }

      const accountName = line.accountName.trim();
      const productName = line.productName.trim() || `${accountName} Purchased`;

      billLines.push({
        accountId: line.accountId,
        accountName,
        amount: price,
        category: accountName,
        description: productName,
        id: createDaybookBillId("saved-bill-line"),
        price,
        productName,
      });
    }

    return billLines;
  };

  const resetForm = (nextSavedBills = savedBills) => {
    setSupplierName("");
    setSelectedSupplierId("");
    setSupplierFocused(false);
    setBillNo(createDefaultBillNo(nextSavedBills));
    setPaymentDate(dateValue());
    setReferenceNo("");
    setPaymentAccountId(
      paymentAccounts[0]?.id ?? DAYBOOK_PAYMENT_ACCOUNTS[0]?.id ?? "",
    );
    setPaymentMethod(PAYMENT_METHODS[0] ?? "Cash");
    setNotes("");
    setLines([createDraftLine()]);
  };

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setMessage(null);
      resetForm();
    }

    onOpenChange(nextOpen);
  };

  const saveBill = async (closeAfterSave: boolean) => {
    const supplier = supplierName.trim();
    const paymentAccount = selectedPaymentAccount;
    const billLines = buildBillLines();
    const nextSubtotal = billLines.reduce((sum, line) => sum + line.price, 0);

    if (!supplier) {
      setMessage({ text: "Select or enter a supplier.", tone: "error" });
      return;
    }

    if (!paymentAccount) {
      setMessage({ text: "Select a payment account.", tone: "error" });
      return;
    }

    if (billLines.some((line) => !line.accountName)) {
      setMessage({
        text: "Select an account name for every row with a price.",
        tone: "error",
      });
      return;
    }

    if (nextSubtotal <= 0 || billLines.length === 0) {
      setMessage({ text: "Enter at least one bill price.", tone: "error" });
      return;
    }

    const nextTotalPaid = nextSubtotal;
    const nextAmountDue = Math.max(nextSubtotal - nextTotalPaid, 0);
    const selectedPaymentMethod =
      paymentAccount.type ?? methodToPaymentType(paymentMethod);

    const savedBill: DaybookBillEntry = {
      amountDue: nextAmountDue,
      billNo: billNo.trim() || createDefaultBillNo(savedBills),
      createdAt: new Date().toISOString(),
      dueDate: paymentDate,
      id: createDaybookBillId("daybook-bill"),
      issueDate: paymentDate,
      lines: billLines,
      notes: notes.trim(),
      partyId: activeSupplier?.id ?? `supplier-${supplier}`,
      partyName: supplier,
      partyType: "supplier",
      paymentAccountId: paymentAccount.id,
      paymentAccountName: paymentAccount.name,
      paymentAccountType: paymentAccount.type,
      paymentDate,
      paymentMethod: selectedPaymentMethod,
      previousBillAmount,
      referenceNo: referenceNo.trim(),
      scope,
      subtotal: nextSubtotal,
      total: nextSubtotal,
      totalPaid: nextTotalPaid,
    };

    try {
      await postBillMutation.mutateAsync({
        billNo: savedBill.billNo,
        items: billLines.map((line) => ({
          accountId: line.accountId,
          accountName: line.accountName,
          amount: line.price,
          description: line.description || line.productName,
          productName: line.productName,
        })),
        notes: savedBill.notes || undefined,
        paymentAccountId: savedBill.paymentAccountId,
        paymentDate: savedBill.paymentDate,
        paymentMethod: savedBill.paymentMethod,
        referenceNo: savedBill.referenceNo || undefined,
        supplier,
      });

      if (activeRetailerSupplier && nextAmountDue > 0) {
        await recordSupplierBillMutation.mutateAsync({
          amount: nextAmountDue,
          billNo: savedBill.billNo,
          referenceNo: savedBill.referenceNo || undefined,
          supplierId: activeRetailerSupplier.id,
        });
      }
    } catch (error) {
      setMessage({
        text:
          error instanceof Error
            ? error.message
            : "Bill could not be posted to accounting.",
        tone: "error",
      });
      return;
    }

    addDaybookBill(savedBill);
    void queryClient.invalidateQueries({
      queryKey: ["shopOwner", "suppliers"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["shopOwner", "supplierStats"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["shopOwner", "suppliers", "daybook-selector"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["warehouse", "supplierStats"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["warehouse", "suppliers", "daybook-selector"],
    });
    void queryClient.invalidateQueries();
    resetForm([...savedBills, savedBill]);

    if (closeAfterSave) {
      setMessage(null);
      onOpenChange(false);
      return;
    }

    setMessage({ text: "Bill saved.", tone: "success" });
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto bg-white p-0 sm:max-w-6xl">
        <DialogHeader className="border-slate-200 border-b px-6 py-5">
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <FileTextIcon className="size-5 text-blue-700" />
            Bill
          </DialogTitle>
        </DialogHeader>

        <div className="px-6 py-5">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_170px]">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <div className="grid gap-2">
                <Label htmlFor="daybook-bill-supplier">Supplier</Label>
                <div className="relative">
                  <Input
                    autoComplete="off"
                    className="h-10"
                    id="daybook-bill-supplier"
                    onBlur={() =>
                      window.setTimeout(() => setSupplierFocused(false), 120)
                    }
                    onChange={(event) => {
                      setSupplierName(event.target.value);
                      setSelectedSupplierId("");
                      setSupplierFocused(true);
                    }}
                    onFocus={() => setSupplierFocused(true)}
                    placeholder="Select supplier"
                    value={supplierName}
                  />
                  {supplierFocused && filteredSuppliers.length > 0 ? (
                    <div className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                      {filteredSuppliers.map((supplier) => (
                        <button
                          className="flex w-full flex-col rounded-md px-3 py-2 text-left text-sm hover:bg-slate-100"
                          key={supplier.id}
                          onClick={() => {
                            setSupplierName(supplier.name);
                            setSelectedSupplierId(supplier.id);
                            setSupplierFocused(false);
                          }}
                          onMouseDown={(event) => event.preventDefault()}
                          type="button"
                        >
                          <span className="block truncate font-medium text-slate-900">
                            {supplier.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="daybook-bill-no">Bill No</Label>
                <Input
                  className="h-10"
                  id="daybook-bill-no"
                  onChange={(event) => setBillNo(event.target.value)}
                  placeholder="INV-2026-001"
                  value={billNo}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="daybook-bill-payment-date">Payment Date</Label>
                <div className="relative">
                  <Input
                    className="h-10"
                    id="daybook-bill-payment-date"
                    onChange={(event) => setPaymentDate(event.target.value)}
                    type="date"
                    value={paymentDate}
                  />
                  <CalendarIcon className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="daybook-bill-reference">Reference No</Label>
                <Input
                  className="h-10"
                  id="daybook-bill-reference"
                  onChange={(event) => setReferenceNo(event.target.value)}
                  placeholder="REF-001"
                  value={referenceNo}
                />
              </div>

              <div className="grid gap-2">
                <Label>Payment Method</Label>
                <Select
                  onValueChange={(value) =>
                    changePaymentMethod(value as PaymentMethodLabel)
                  }
                  value={paymentMethod}
                >
                  <SelectTrigger className="!h-10 min-h-10 w-full bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((method) => (
                      <SelectItem key={method} value={method}>
                        {method}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label>Payment Account*</Label>
                <Select
                  onValueChange={setPaymentAccountId}
                  value={paymentAccountId}
                >
                  <SelectTrigger className="!h-10 min-h-10 w-full bg-white">
                    <SelectValue placeholder="Select payment account" />
                  </SelectTrigger>
                  <SelectContent>
                    {paymentAccounts.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-right">
              <div className="font-semibold text-slate-500 text-xs uppercase">
                Amount
              </div>
              <div className="mt-1 font-bold text-2xl text-slate-900 tabular-nums">
                {money(subtotal)}
              </div>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200">
            <div className="min-w-[780px]">
              <div className="grid grid-cols-[repeat(3,minmax(0,1fr))_52px] border-slate-200 border-b bg-slate-50 px-4 py-3 font-semibold text-slate-700 text-xs uppercase">
                <div>Account Name*</div>
                <div>Product Name</div>
                <div className="text-right">Price</div>
                <div />
              </div>
              {lines.map((line, index) => (
                <div
                  className="grid grid-cols-[repeat(3,minmax(0,1fr))_52px] items-center gap-2 border-slate-200 border-b px-4 py-3 last:border-b-0"
                  key={line.id}
                >
                  <BillAccountNameInput
                    label={`Account name ${index + 1}`}
                    loading={accountsLoading}
                    onSelect={(account) => updateAccount(line.id, account.name)}
                    options={billAccounts}
                    value={line.accountName}
                  />
                  <Input
                    aria-label={`Product name ${index + 1}`}
                    className="h-10 w-full"
                    onChange={(event) =>
                      updateLine(line.id, "productName", event.target.value)
                    }
                    placeholder="What was bought"
                    value={line.productName}
                  />
                  <Input
                    aria-label={`Price ${index + 1}`}
                    className="h-10 w-full text-right tabular-nums"
                    inputMode="decimal"
                    onChange={(event) =>
                      updateLine(line.id, "price", event.target.value)
                    }
                    placeholder="0.00"
                    value={line.price}
                  />
                  <Button
                    aria-label={`Remove bill row ${index + 1}`}
                    className="text-slate-400 hover:text-red-600"
                    onClick={() => removeLine(line.id)}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2Icon className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Button onClick={addLine} type="button" variant="outline">
              <PlusIcon data-icon="inline-start" />
              Add Row
            </Button>
            <Button onClick={clearLines} type="button" variant="outline">
              Clear
            </Button>
          </div>

          <div className="mt-6 grid gap-6 border-slate-200 border-t pt-5 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="grid gap-2">
              <Label htmlFor="daybook-bill-notes">Notes</Label>
              <Textarea
                className="min-h-28"
                id="daybook-bill-notes"
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Short note for this bill"
                value={notes}
              />
            </div>

            <div className="grid content-start gap-2 text-sm">
              <SummaryLine label="Subtotal" value={money(subtotal)} />
              <SummaryLine label="Total" value={money(subtotal)} />
              <SummaryLine label="Total Paid" value={money(totalPaid)} />
              <SummaryLine label="Amount Due" value={money(amountDue)} strong />
            </div>
          </div>

          {message ? (
            <div
              className={`mt-4 rounded-lg px-4 py-3 font-medium text-sm ${
                message.tone === "error"
                  ? "bg-red-50 text-red-700"
                  : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {message.text}
            </div>
          ) : null}

          <div className="mt-6 flex justify-end gap-2 border-slate-200 border-t pt-4">
            <Button
              onClick={() => saveBill(false)}
              type="button"
              variant="outline"
            >
              <Share2Icon data-icon="inline-start" />
              Save & Share
            </Button>
            <Button onClick={() => saveBill(true)} type="button">
              <SaveIcon data-icon="inline-start" />
              Save & Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SummaryLine({
  label,
  strong,
  value,
}: {
  label: string;
  strong?: boolean;
  value: string;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-4">
      <span className={strong ? "font-semibold text-slate-900" : ""}>
        {label}
      </span>
      <span
        className={`font-semibold tabular-nums ${
          strong ? "text-slate-950" : "text-slate-700"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

/**
 * Searchable account list. It opens in a popover, so the table can't cut it
 * off, and holds only accounts that exist in Finance (client 2026-12-21).
 */
function BillAccountNameInput({
  label,
  loading,
  onSelect,
  options,
  value,
}: {
  label: string;
  loading: boolean;
  onSelect: (account: BillAccountOption) => void;
  options: BillAccountOption[];
  value: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover modal onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-expanded={open}
          aria-label={label}
          className="h-10 w-full justify-between px-3 font-normal"
          role="combobox"
          type="button"
          variant="outline"
        >
          <span
            className={cn("truncate", !value && "text-muted-foreground")}
          >
            {value || "Select account"}
          </span>
          <ChevronsUpDownIcon className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
      >
        <Command
          // Names where a word starts with the search come first: "rent" finds
          // Rent before Other Current Assets.
          filter={(text, search) => {
            const at = ` ${text.toLowerCase()}`;
            const term = search.trim().toLowerCase();
            if (at.includes(` ${term}`)) return 1;
            return at.includes(term) ? 0.5 : 0;
          }}
        >
          <CommandInput placeholder="Search account" />
          <CommandList>
            <CommandEmpty>
              {loading ? "Loading accounts…" : "No account found."}
            </CommandEmpty>
            <CommandGroup>
              {options.map((account) => (
                <CommandItem
                  key={account.id}
                  onSelect={() => {
                    onSelect(account);
                    setOpen(false);
                  }}
                  value={account.name}
                >
                  {account.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
