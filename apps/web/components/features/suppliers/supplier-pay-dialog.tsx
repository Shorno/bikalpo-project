"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { orpc } from "@/utils/orpc";

export type PayablePurchase = {
  id: number;
  number: string;
  date: string | Date | null;
  due: number;
};

const money = (value: number) =>
  `৳ ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/**
 * Pays a manual supplier against one purchase (client review 2026-12-12:
 * payments go per invoice/order, never as a lump sum). Uses the manual
 * purchase payment the purchase page already records, so the purchase due,
 * the supplier balance and Payment History all move together.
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pay {supplierName}</DialogTitle>
          <DialogDescription>
            Pay against one purchase. It updates that purchase's due and the
            supplier's balance.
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
  const [method, setMethod] = useState<"cash" | "bank">("cash");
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

  const value = Number(amount);
  const tooMuch = selected ? value > selected.due + 0.001 : false;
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
      className="grid min-w-0 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && !pay.isPending) pay.mutate();
      }}
    >
      <div className="grid min-w-0 gap-2">
        <Label htmlFor="pay-purchase">Purchase</Label>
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
                <span className="shrink-0 text-muted-foreground">
                  · Due {money(row.due)}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid min-w-0 gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="pay-amount">Amount</Label>
          {selected ? (
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => setAmount(String(selected.due))}
            >
              Full due {money(selected.due)}
            </button>
          ) : null}
        </div>
        <Input
          id="pay-amount"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          aria-invalid={tooMuch || undefined}
          className="tabular-nums"
        />
        {tooMuch ? (
          <p className="text-xs text-destructive">
            More than the {money(selected?.due ?? 0)} due on this purchase.
          </p>
        ) : null}
      </div>

      <div className="grid min-w-0 gap-2">
        <Label>Method</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          value={method}
          onValueChange={(next) => next && setMethod(next as "cash" | "bank")}
          className="w-full"
        >
          <ToggleGroupItem
            value="cash"
            className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:font-semibold data-[state=on]:text-primary"
          >
            Cash
          </ToggleGroupItem>
          <ToggleGroupItem
            value="bank"
            className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:font-semibold data-[state=on]:text-primary"
          >
            Bank
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="grid min-w-0 gap-2">
        <Label htmlFor="pay-account">Paid from</Label>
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

      <div className="grid min-w-0 gap-2">
        <Label htmlFor="pay-reference">
          Reference{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id="pay-reference"
          maxLength={180}
          placeholder="Cheque, transfer or receipt number"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
        />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || pay.isPending}>
          {pay.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Wallet className="size-4" />
          )}
          Pay {value > 0 ? money(value) : ""}
        </Button>
      </DialogFooter>
    </form>
  );
}
