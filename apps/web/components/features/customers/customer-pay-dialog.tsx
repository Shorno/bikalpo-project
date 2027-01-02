"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, SaveIcon, WalletIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  type PayReference,
  ReferencePicker,
  SummaryLine,
} from "@/components/features/suppliers/supplier-pay-dialog";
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
import { orderPaymentLabel } from "@/lib/order-payment-label";
import { orpc } from "@/utils/orpc";

/** A customer order or walk-in sale that still has a due. */
export type PayableCustomerPurchase = {
  /** The purchase row's id in Purchase History. */
  rowId: string;
  kind: "order" | "pos";
  id: number;
  number: string;
  date: string | Date | null;
  due: number;
};

/** What the customer paid in the app, waiting for the seller to receive it. */
export type SentCustomerPayment = {
  amount: number;
  method: string;
  reference: string | null;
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
 * Records a payment a customer made (client 2026-12-18), online or offline
 * customer alike, in the same layout as supplier Pay: the customer is
 * filled in, Reference lists the order's due invoices, all ticked. One
 * invoice ticked: the amount can be changed up to its due; several: each is
 * paid in full. A walk-in sale is its own single reference.
 */
export function CustomerPayDialog({
  customerName,
  purchases,
  rowId,
  sent,
  onClose,
  onPaid,
}: {
  customerName: string;
  /** Purchases that still have a due, oldest first. */
  purchases: PayableCustomerPurchase[];
  /** The purchase to take payment on; null keeps the dialog closed. */
  rowId: string | null;
  sent?: SentCustomerPayment | null;
  onClose: () => void;
  onPaid: () => void;
}) {
  const target = purchases.find((row) => row.rowId === rowId) ?? null;
  return (
    <Dialog open={rowId !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="max-h-[92vh] overflow-y-auto p-0 sm:max-w-3xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById("customer-pay-amount")?.focus();
        }}
      >
        <DialogHeader className="border-b px-5 py-4 sm:px-6">
          <DialogTitle className="flex items-center gap-2 text-lg font-bold">
            <WalletIcon className="size-5 text-blue-700" />
            Payment
          </DialogTitle>
          <DialogDescription>
            Record a payment from {customerName}
            {target ? ` for ${target.number}` : ""}.
          </DialogDescription>
        </DialogHeader>
        {target ? (
          <PayForm
            key={target.rowId}
            customerName={customerName}
            target={target}
            sent={sent}
            onClose={onClose}
            onPaid={onPaid}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PayForm({
  customerName,
  target,
  sent,
  onClose,
  onPaid,
}: {
  customerName: string;
  target: PayableCustomerPurchase;
  sent?: SentCustomerPayment | null;
  onClose: () => void;
  onPaid: () => void;
}) {
  const isOrder = target.kind === "order";
  const [method, setMethod] = useState<Method>(
    sent && sent.method !== "cash" ? "bank" : "cash",
  );
  const [accountId, setAccountId] = useState("");
  const [paymentDate, setPaymentDate] = useState(today);
  const [unticked, setUnticked] = useState<Set<number>>(() => new Set());
  const [amount, setAmount] = useState("");
  const [idempotencyKey] = useState(
    () => `customer-pay-${crypto.randomUUID()}`,
  );

  const options = useQuery({
    ...orpc.customerPage.payOptions.queryOptions({
      input: { orderId: target.id },
    }),
    enabled: isOrder,
  });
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
  const picked = references.filter((item) => !unticked.has(item.id));
  const single = picked.length === 1 ? picked[0] : null;
  const totalDue = round2(picked.reduce((sum, item) => sum + item.due, 0));
  // An order billed without invoices is paid as the order itself.
  const orderOnly = isOrder && options.data?.orderOnly === true;
  const pickable = isOrder && !orderOnly;

  const singleId = single?.id;
  const singleDue = single?.due;
  useEffect(() => {
    if (singleId !== undefined && singleDue !== undefined) {
      setAmount(String(singleDue));
    }
  }, [singleId, singleDue]);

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

  const toggle = (id: number) =>
    setUnticked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const pay = useMutation({
    mutationFn: () =>
      orpc.customerPage.pay.call({
        kind: target.kind,
        id: target.id,
        invoiceIds: isOrder ? picked.map((item) => item.id) : [],
        amount: value,
        paymentDate,
        paymentMethod: method,
        paymentAccountId: Number(accountId),
        idempotencyKey,
      }),
    onSuccess: (result) => {
      const billNo = result.payment?.billNo;
      toast.success(
        `Recorded ${money(value)} from ${customerName}${billNo ? ` (${billNo})` : ""}`,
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
      {sent ? (
        <p className="mb-4 rounded-lg border bg-muted/40 px-4 py-3 text-sm break-words">
          <span className="text-muted-foreground">Customer paid: </span>
          <span className="font-semibold tabular-nums">
            {money(sent.amount)}
          </span>{" "}
          · {orderPaymentLabel({ paymentMethod: sent.method }, sent.reference)}
        </p>
      ) : null}
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_150px]">
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="customer-pay-name">Customer</Label>
            <Input id="customer-pay-name" value={customerName} readOnly />
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="customer-pay-date">Payment Date</Label>
            <Input
              id="customer-pay-date"
              type="date"
              value={paymentDate}
              max={today()}
              onChange={(event) => setPaymentDate(event.target.value)}
              aria-invalid={badDate || undefined}
            />
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="pay-reference">Reference</Label>
            {pickable ? (
              <ReferencePicker
                references={references}
                unticked={unticked}
                loading={loadingReferences}
                onToggle={toggle}
                onAll={(all) =>
                  setUnticked(
                    all ? new Set() : new Set(references.map((r) => r.id)),
                  )
                }
              />
            ) : (
              <Input
                id="pay-reference"
                readOnly
                className="tabular-nums"
                value={references[0]?.number ?? target.number}
              />
            )}
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="customer-pay-method">Payment Method</Label>
            <Select
              value={method}
              onValueChange={(next) => setMethod(next as Method)}
            >
              <SelectTrigger
                id="customer-pay-method"
                className="w-full min-w-0"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="bank">Bank</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid min-w-0 gap-2">
            <Label htmlFor="customer-pay-account">Payment Account*</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger
                id="customer-pay-account"
                className="w-full min-w-0"
              >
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

      <div className="mt-6 overflow-hidden rounded-lg border">
        <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3 border-b bg-muted/40 px-4 py-3 text-xs font-semibold uppercase text-muted-foreground sm:grid-cols-[minmax(0,1fr)_8rem_8rem_10rem]">
          <div>
            {pickable ? "Invoice No" : isOrder ? "Order No" : "Sale No"}
          </div>
          <div className="hidden sm:block">Date</div>
          <div className="hidden text-right sm:block">Due</div>
          <div className="text-right">Receive</div>
        </div>
        {loadingReferences ? (
          <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading invoices…
          </p>
        ) : references.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted-foreground">
            Nothing is due on {target.number}.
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
                  id="customer-pay-amount"
                  aria-label={`Amount received on ${item.number}`}
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  aria-invalid={tooMuch || undefined}
                  className="h-9 text-right tabular-nums"
                />
              ) : (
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
            With several invoices each is paid in full. Tick one to take part of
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
            Full due
          </button>
        ) : null}
      </div>

      <div className="mt-4 grid gap-2 border-t pt-4 text-sm sm:ml-auto sm:w-72">
        <SummaryLine label="Due" value={money(totalDue)} />
        <SummaryLine label="Receiving Now" value={money(value)} />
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
