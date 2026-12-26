"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDownIcon, FileTextIcon, Loader2, SaveIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

export type PayablePurchase = {
  id: number;
  number: string;
  date: string | Date | null;
  due: number;
};

/** One line the payment can go to: an invoice, or a manual purchase. */
export type PayReference = {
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

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Pays a supplier order in the Day Book Bill layout (client 2026-12-17):
 * the supplier is filled in, the bill number is automatic, and Reference
 * lists the order's due invoices, all ticked. With one invoice ticked the
 * amount can be changed up to its due; with several, each is paid in full,
 * so the amount is their total and every invoice's paid amount is known.
 * A manual supplier's purchase is its own single reference.
 */
export function SupplierPayDialog({
  supplierKind,
  supplierName,
  purchases,
  purchaseId,
  invoiceId,
  onClose,
  onPaid,
}: {
  supplierKind: "manual" | "connected";
  supplierName: string;
  /** Orders that still owe money, oldest first. */
  purchases: PayablePurchase[];
  /** The order to pay; null keeps the dialog closed. */
  purchaseId: number | null;
  /** Only this invoice of the order is ticked to begin with. */
  invoiceId?: number;
  onClose: () => void;
  onPaid: () => void;
}) {
  const target = purchases.find((row) => row.id === purchaseId) ?? null;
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
            Pay {supplierName}
            {target ? ` for ${target.number}` : ""}.
          </DialogDescription>
        </DialogHeader>
        {target ? (
          // A fresh form each time the dialog opens.
          <PayForm
            key={target.id}
            supplierKind={supplierKind}
            supplierName={supplierName}
            target={target}
            invoiceId={invoiceId}
            onClose={onClose}
            onPaid={onPaid}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PayForm({
  supplierKind,
  supplierName,
  target,
  invoiceId,
  onClose,
  onPaid,
}: {
  supplierKind: "manual" | "connected";
  supplierName: string;
  target: PayablePurchase;
  invoiceId?: number;
  onClose: () => void;
  onPaid: () => void;
}) {
  const isOrder = supplierKind === "connected";
  const [method, setMethod] = useState<Method>("cash");
  const [accountId, setAccountId] = useState("");
  const [paymentDate, setPaymentDate] = useState(today);
  /** Invoices the buyer unticked; none until a tick is changed. */
  const [changed, setChanged] = useState<Set<number> | null>(null);
  const [amount, setAmount] = useState("");
  // One key per opening, so a double click can't pay twice.
  const [idempotencyKey] = useState(
    () => `supplier-pay-${crypto.randomUUID()}`,
  );

  const options = useQuery(
    orpc.purchase.payOptions.queryOptions({
      input: { orderId: isOrder ? target.id : undefined },
    }),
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

  const references: PayReference[] = useMemo(
    () =>
      isOrder
        ? (options.data?.invoices ?? [])
            .filter((item) => item.due > 0)
            .map((item) => ({
              id: item.id,
              number: item.number,
              date: item.date,
              due: item.due,
            }))
        : [
            {
              id: target.id,
              number: target.number,
              date: target.date,
              due: target.due,
            },
          ],
    [isOrder, options.data, target],
  );
  /** To begin with all are ticked, or only the one it was opened for. */
  const unticked =
    changed ??
    new Set(
      references.some((item) => item.id === invoiceId)
        ? references.flatMap((item) => (item.id === invoiceId ? [] : [item.id]))
        : [],
    );
  const picked = references.filter((item) => !unticked.has(item.id));
  const single = picked.length === 1 ? picked[0] : null;
  const totalDue = round2(picked.reduce((sum, item) => sum + item.due, 0));

  // With one reference ticked, its due is the starting amount.
  const singleId = single?.id;
  const singleDue = single?.due;
  useEffect(() => {
    if (singleId !== undefined && singleDue !== undefined) {
      setAmount(String(singleDue));
    }
  }, [singleId, singleDue]);

  // Pick the default (or only) account for the chosen method.
  useEffect(() => {
    if (methodAccounts.some((account) => account.id === accountId)) return;
    const preferred =
      methodAccounts.find((account) => account.isDefault) ?? methodAccounts[0];
    setAccountId(preferred?.id ?? "");
  }, [methodAccounts, accountId]);

  const value = single ? Number(amount) || 0 : totalDue;
  const tooMuch = single ? value > single.due + 0.001 : false;
  const badDate = !paymentDate || paymentDate > today();
  const valid =
    picked.length > 0 && value > 0 && !tooMuch && !badDate && !!accountId;

  const toggle = (id: number) => {
    const next = new Set(unticked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setChanged(next);
  };

  const pay = useMutation({
    mutationFn: () =>
      isOrder
        ? orpc.purchase.payOrderInvoices.call({
            orderId: target.id,
            invoiceIds: picked.map((item) => item.id),
            amount: value,
            paymentDate,
            paymentMethod: method,
            paymentAccountId: Number(accountId),
            idempotencyKey,
          })
        : orpc.purchase.addManualPayment.call({
            purchaseId: target.id,
            amount: value,
            paymentDate,
            paymentMethod: method,
            paymentAccountId: Number(accountId),
            idempotencyKey,
          }),
    onSuccess: (result) => {
      const billNo = result.payment?.billNo;
      toast.success(
        `Paid ${money(value)} to ${supplierName}${billNo ? ` (${billNo})` : ""}`,
      );
      onPaid();
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });

  const loadingReferences = isOrder && options.isLoading;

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
            <Label htmlFor="pay-bill">Bill No</Label>
            <Input
              id="pay-bill"
              readOnly
              className="tabular-nums"
              value={options.data?.nextBillNo ?? "…"}
              title="Given automatically when you save"
            />
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="pay-date">Payment Date</Label>
            <Input
              id="pay-date"
              type="date"
              value={paymentDate}
              max={today()}
              onChange={(event) => setPaymentDate(event.target.value)}
              aria-invalid={badDate || undefined}
            />
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="pay-reference">Reference</Label>
            {isOrder ? (
              <ReferencePicker
                references={references}
                unticked={unticked}
                loading={loadingReferences}
                onToggle={toggle}
                onAll={(all) =>
                  setChanged(
                    all ? new Set() : new Set(references.map((r) => r.id)),
                  )
                }
              />
            ) : (
              <Input
                id="pay-reference"
                readOnly
                className="tabular-nums"
                value={target.number}
              />
            )}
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

      {/* What is being paid: each ticked reference with its due. */}
      <div className="mt-6 overflow-hidden rounded-lg border">
        <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3 border-b bg-muted/40 px-4 py-3 text-xs font-semibold uppercase text-muted-foreground sm:grid-cols-[minmax(0,1fr)_8rem_8rem_10rem]">
          <div>{isOrder ? "Invoice No" : "Purchase No"}</div>
          <div className="hidden sm:block">
            {isOrder ? "Invoice Date" : "Purchase Date"}
          </div>
          <div className="hidden text-right sm:block">Due</div>
          <div className="text-right">Pay</div>
        </div>
        {loadingReferences ? (
          <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading invoices…
          </p>
        ) : references.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted-foreground">
            No invoice of this order has a due.
          </p>
        ) : picked.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted-foreground">
            Tick at least one invoice under Reference.
          </p>
        ) : (
          picked.map((item) => (
            <div
              key={item.id}
              className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-3 border-b px-4 py-3 text-sm last:border-b-0 sm:grid-cols-[minmax(0,1fr)_8rem_8rem_10rem]"
            >
              <div className="min-w-0 break-all font-medium tabular-nums sm:truncate sm:break-normal">
                {item.number}
                {/* On a phone the date and due sit under the number. */}
                <span className="block text-xs font-normal text-muted-foreground sm:hidden">
                  {shortDate(item.date)} · Due {money(item.due)}
                </span>
              </div>
              <div className="hidden tabular-nums text-muted-foreground sm:block">
                {shortDate(item.date)}
              </div>
              <div className="hidden text-right tabular-nums sm:block">
                {money(item.due)}
              </div>
              {single ? (
                <Input
                  id="pay-amount"
                  aria-label={`Amount to pay on ${item.number}`}
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  aria-invalid={tooMuch || undefined}
                  className="h-9 text-right tabular-nums"
                />
              ) : (
                // Several invoices: each is paid in full.
                <div className="text-right font-medium tabular-nums">
                  {money(item.due)}
                </div>
              )}
            </div>
          ))
        )}
      </div>
      <div className="mt-2 flex min-h-5 items-center justify-between gap-2 text-xs">
        {tooMuch && single ? (
          <p className="text-destructive">
            More than the {money(single.due)} due on {single.number}.
          </p>
        ) : picked.length > 1 ? (
          <p className="text-muted-foreground">
            With several invoices each is paid in full. Tick one to pay part of
            it.
          </p>
        ) : (
          <span />
        )}
        {single && value !== single.due ? (
          <button
            type="button"
            className="shrink-0 text-primary hover:underline"
            onClick={() => setAmount(String(single.due))}
          >
            Pay full due
          </button>
        ) : null}
      </div>

      <div className="mt-4 grid gap-2 border-t pt-4 text-sm sm:ml-auto sm:w-72">
        <SummaryLine label="Bill Due" value={money(totalDue)} />
        <SummaryLine label="Paying Now" value={money(value)} />
        <SummaryLine
          label="Due After"
          value={money(Math.max(totalDue - value, 0))}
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

/** Reference: the order's due invoices, ticked or not (client 2026-12-17). */
export function ReferencePicker({
  references,
  unticked,
  loading,
  onToggle,
  onAll,
}: {
  references: PayReference[];
  unticked: Set<number>;
  loading: boolean;
  onToggle: (id: number) => void;
  onAll: (all: boolean) => void;
}) {
  const ticked = references.filter((item) => !unticked.has(item.id));
  const allTicked = ticked.length === references.length;
  const label = loading
    ? "Loading invoices…"
    : references.length === 0
      ? "No due invoice"
      : ticked.length === 0
        ? "Select invoices"
        : ticked.map((item) => item.number).join(", ");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          id="pay-reference"
          type="button"
          variant="outline"
          disabled={loading || references.length === 0}
          className="w-full min-w-0 justify-between px-3 font-normal"
        >
          <span
            className={cn(
              "truncate tabular-nums",
              ticked.length === 0 && "text-muted-foreground",
            )}
          >
            {label}
          </span>
          <ChevronDownIcon className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-1">
        {references.length > 1 ? (
          <label className="flex cursor-pointer items-center gap-2 rounded-sm border-b px-2 py-2 text-sm font-medium hover:bg-muted">
            <Checkbox
              checked={allTicked}
              onCheckedChange={() => onAll(!allTicked)}
            />
            All invoices
          </label>
        ) : null}
        {references.map((item) => (
          <label
            key={item.id}
            className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-2 text-sm hover:bg-muted"
          >
            <Checkbox
              checked={!unticked.has(item.id)}
              onCheckedChange={() => onToggle(item.id)}
            />
            <span className="min-w-0 flex-1 truncate tabular-nums">
              {item.number}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              Due {money(item.due)}
            </span>
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function SummaryLine({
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
