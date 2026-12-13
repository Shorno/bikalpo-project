"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarIcon, FileTextIcon, Loader2, SaveIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { orpc } from "@/utils/orpc";

export type PayablePurchase = {
  id: number;
  number: string;
  date: string | Date | null;
  due: number;
};

type Method = "cash" | "bank";

const money = (value: number) =>
  `৳ ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const shortDate = (value: string | Date | null) =>
  value
    ? new Date(value).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/**
 * Pays a manual supplier against one purchase, in the Day Book Bill layout
 * (client review 2026-12-14: Pay opens "the Bill interface"). Payments still
 * go per purchase, never as a lump sum, through the manual purchase payment,
 * so the purchase due, the supplier balance and Payment History move
 * together. How payments split across orders is for a later review.
 */
export function SupplierPayDialog({
  supplierName,
  purchases,
  purchaseId,
  onClose,
  onPaid,
}: {
  supplierName: string;
  /** Purchases that still owe money, oldest first. */
  purchases: PayablePurchase[];
  /** The purchase to pay; null keeps the dialog closed. */
  purchaseId: number | null;
  onClose: () => void;
  onPaid: () => void;
}) {
  return (
    <Dialog
      open={purchaseId !== null}
      onOpenChange={(next) => !next && onClose()}
    >
      <DialogContent
        className="max-h-[92vh] overflow-y-auto p-0 sm:max-w-3xl"
        // Start on the amount, not the read-only Supplier field.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById("pay-amount")?.focus();
        }}
      >
        <DialogHeader className="border-b px-5 py-4 sm:px-6">
          <DialogTitle className="flex items-center gap-2 text-lg font-bold">
            <FileTextIcon className="size-5 text-blue-700" />
            Bill
          </DialogTitle>
          <DialogDescription>
            Pay {supplierName} against one purchase.
          </DialogDescription>
        </DialogHeader>
        {purchaseId !== null ? (
          // A fresh form each time the dialog opens.
          <PayForm
            key={purchaseId}
            supplierName={supplierName}
            purchases={purchases}
            purchaseId={purchaseId}
            onClose={onClose}
            onPaid={onPaid}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PayForm({
  supplierName,
  purchases,
  purchaseId,
  onClose,
  onPaid,
}: {
  supplierName: string;
  purchases: PayablePurchase[];
  purchaseId: number;
  onClose: () => void;
  onPaid: () => void;
}) {
  const [selectedId, setSelectedId] = useState(String(purchaseId));
  const [amount, setAmount] = useState(() => {
    const row = purchases.find((item) => item.id === purchaseId);
    return row ? String(row.due) : "";
  });
  const [method, setMethod] = useState<Method>("cash");
  const [accountId, setAccountId] = useState("");
  const [reference, setReference] = useState("");
  // One key per opening, so a double click can't pay twice.
  const [idempotencyKey] = useState(
    () => `supplier-pay-${crypto.randomUUID()}`,
  );

  const accounts = useQuery(
    orpc.finance.getPaymentAccounts.queryOptions({ input: {} }),
  );
  const methodAccounts = useMemo(
    () =>
      (accounts.data?.paymentAccounts ?? []).filter(
        (account) => account.type === method,
      ),
    [accounts.data, method],
  );
  const selected = purchases.find((row) => String(row.id) === selectedId);

  // Pick the default (or only) account for the chosen method.
  useEffect(() => {
    if (methodAccounts.some((account) => account.id === accountId)) return;
    const preferred =
      methodAccounts.find((account) => account.isDefault) ?? methodAccounts[0];
    setAccountId(preferred?.id ?? "");
  }, [methodAccounts, accountId]);

  const value = Number(amount) || 0;
  const billDue = selected?.due ?? 0;
  const tooMuch = selected ? value > billDue + 0.001 : false;
  const valid = !!selected && value > 0 && !tooMuch && !!accountId;

  const pay = useMutation({
    mutationFn: () =>
      orpc.purchase.addManualPayment.call({
        purchaseId: Number(selectedId),
        amount: value,
        paymentMethod: method,
        paymentAccountId: Number(accountId),
        referenceNo: reference.trim() || null,
        idempotencyKey,
      }),
    onSuccess: () => {
      toast.success(
        `Paid ${money(value)} to ${supplierName} for ${selected?.number ?? "the purchase"}`,
      );
      onPaid();
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <form
      className="px-5 py-5 sm:px-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && !pay.isPending) pay.mutate();
      }}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_150px]">
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="pay-supplier">Supplier</Label>
            <Input id="pay-supplier" value={supplierName} readOnly />
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="pay-purchase">Bill No</Label>
            <Select
              value={selectedId}
              onValueChange={(next) => {
                setSelectedId(next);
                const row = purchases.find((item) => String(item.id) === next);
                if (row) setAmount(String(row.due));
              }}
            >
              <SelectTrigger id="pay-purchase" className="w-full min-w-0">
                <SelectValue placeholder="Choose a purchase" />
              </SelectTrigger>
              <SelectContent>
                {purchases.map((row) => (
                  <SelectItem key={row.id} value={String(row.id)}>
                    <span className="truncate tabular-nums">{row.number}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="pay-date">Payment Date</Label>
            <div className="relative">
              <Input
                id="pay-date"
                type="date"
                value={today()}
                readOnly
                title="Payments are recorded today"
              />
              <CalendarIcon className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="pay-reference">Reference No</Label>
            <Input
              id="pay-reference"
              maxLength={180}
              placeholder="Cheque or transfer no."
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="pay-method">Payment Method</Label>
            <Select
              value={method}
              onValueChange={(next) => setMethod(next as Method)}
            >
              <SelectTrigger id="pay-method" className="w-full min-w-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="bank">Bank</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="pay-account">Payment Account*</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger id="pay-account" className="w-full min-w-0">
                <SelectValue
                  placeholder={
                    accounts.isLoading
                      ? "Loading accounts…"
                      : `No ${method} account`
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {methodAccounts.map((account) => (
                  <SelectItem key={account.id} value={account.id}>
                    {account.name}
                    <span className="text-muted-foreground tabular-nums">
                      · {money(account.balance)}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="rounded-lg border bg-muted/40 px-4 py-3 text-right md:self-start">
          <div className="text-xs font-semibold uppercase text-muted-foreground">
            Amount
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            {money(value)}
          </div>
        </div>
      </div>

      {/* The bill being paid: one purchase, with what is still due on it. */}
      <div className="mt-6 overflow-hidden rounded-lg border">
        <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3 border-b bg-muted/40 px-4 py-3 text-xs font-semibold uppercase text-muted-foreground sm:grid-cols-[minmax(0,1fr)_8rem_8rem_10rem]">
          <div>Bill No</div>
          <div className="hidden sm:block">Purchase Date</div>
          <div className="hidden text-right sm:block">Due</div>
          <div className="text-right">Pay</div>
        </div>
        {selected ? (
          <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-3 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_8rem_8rem_10rem]">
            <div className="min-w-0 break-all font-medium tabular-nums sm:truncate sm:break-normal">
              {selected.number}
              {/* On a phone the date and due sit under the number. */}
              <span className="block text-xs font-normal text-muted-foreground sm:hidden">
                {shortDate(selected.date)} · Due {money(billDue)}
              </span>
            </div>
            <div className="hidden tabular-nums text-muted-foreground sm:block">
              {shortDate(selected.date)}
            </div>
            <div className="hidden text-right tabular-nums sm:block">
              {money(billDue)}
            </div>
            <Input
              id="pay-amount"
              aria-label={`Amount to pay on ${selected.number}`}
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              aria-invalid={tooMuch || undefined}
              className="h-9 text-right tabular-nums"
            />
          </div>
        ) : null}
      </div>
      <div className="mt-2 flex min-h-5 items-center justify-between gap-2 text-xs">
        {tooMuch ? (
          <p className="text-destructive">
            More than the {money(billDue)} due on this purchase.
          </p>
        ) : (
          <span />
        )}
        {selected && value !== billDue ? (
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => setAmount(String(billDue))}
          >
            Pay full due
          </button>
        ) : null}
      </div>

      <div className="mt-4 grid gap-2 border-t pt-4 text-sm sm:ml-auto sm:w-72">
        <SummaryLine label="Bill Due" value={money(billDue)} />
        <SummaryLine label="Paying Now" value={money(value)} />
        <SummaryLine
          label="Due After"
          value={money(Math.max(billDue - value, 0))}
          strong
        />
      </div>

      <div className="mt-6 flex justify-end gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || pay.isPending}>
          {pay.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <SaveIcon className="size-4" />
          )}
          Save & Close
        </Button>
      </div>
    </form>
  );
}

function SummaryLine({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className={strong ? "font-semibold" : "text-muted-foreground"}>
        {label}
      </span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
}
