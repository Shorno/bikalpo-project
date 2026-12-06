"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  Box,
  CircleDollarSign,
  Loader2,
  PackageCheck,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";
import { purchaseCharges } from "./purchase-order-charges";
import {
  EmptyHistory,
  historyDateTime,
  historyLabel,
  historyMoney,
  StatusBadge,
} from "./purchase-lifecycle-history";

type RecordTab = "activity" | "payment" | "inventory" | "accounting";

const recordTabs: Array<{
  icon: typeof BookOpen;
  label: string;
  value: RecordTab;
}> = [
  { icon: BookOpen, label: "Activity", value: "activity" },
  { icon: CircleDollarSign, label: "Payment", value: "payment" },
  { icon: Box, label: "Inventory", value: "inventory" },
  { icon: PackageCheck, label: "Accounting", value: "accounting" },
];

const PAYMENT_METHODS: Record<string, string> = {
  cash_on_delivery: "Cash",
  bkash: "bKash",
  nagad: "Nagad",
  bank_transfer: "Bank Transfer",
  card: "Card",
};

const quantity = (value: unknown) =>
  Number(value ?? 0).toLocaleString("en-BD");

/**
 * One platform purchase from Purchase History, laid out like Add Stock
 * (client, 2026-12-04): details and items on top; note and activity on the
 * left with the money, subtotal to return amount, on the right. A quantity
 * the supplier changed shows the ordered amount in brackets.
 */
export function PurchaseHistoryDetail({
  orderId,
  backHref,
}: {
  orderId: number;
  backHref: string;
}) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<RecordTab>("activity");
  const [paymentAccountId, setPaymentAccountId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const detailQuery = useQuery({
    enabled: orderId > 0,
    queryFn: () => orpc.purchaseLifecycle.getDetail.call({ orderId }),
    queryKey: ["purchase-lifecycle-detail", orderId],
    retry: false,
  });
  const detail = detailQuery.data;
  const accountsQuery = useQuery({
    enabled: tab === "payment",
    queryFn: () => orpc.finance.getPaymentAccounts.call({}),
    queryKey: ["purchase-payment-accounts", orderId],
  });
  const paymentAccounts = accountsQuery.data?.paymentAccounts ?? [];
  const pendingPayment = detail?.paymentHistory.find(
    (row) => row.entryType === "payment" && row.status === "pending",
  );
  const refundPending = detail?.paymentHistory.find(
    (row) => row.entryType === "payment" && row.status === "refund_pending",
  );

  useEffect(() => {
    if (!detail?.order) return;
    const nextAmount = pendingPayment
      ? Number(pendingPayment.amount)
      : Number(detail.order.dueAmount ?? 0);
    setPaymentAmount(nextAmount > 0 ? String(nextAmount) : "");
  }, [detail?.order, pendingPayment]);

  useEffect(() => {
    if (!paymentAccountId && paymentAccounts[0]) {
      setPaymentAccountId(paymentAccounts[0].id);
    }
  }, [paymentAccountId, paymentAccounts]);

  const refreshPurchase = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["purchase-lifecycle-detail", orderId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["purchase-lifecycle-history"],
      }),
      queryClient.invalidateQueries({
        queryKey: ["purchase-payment-accounts"],
      }),
    ]);
  };
  const selectedAccount = () => {
    const account = paymentAccounts.find((row) => row.id === paymentAccountId);
    if (!account) throw new Error("Select a Cash or Bank account");
    return account;
  };
  const completePayment = useMutation({
    mutationFn: async () => {
      const account = selectedAccount();
      const amount = Number(paymentAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Enter a payment amount greater than zero");
      }
      return orpc.purchaseLifecycle.completePayment.call({
        amount,
        idempotencyKey: crypto.randomUUID(),
        orderId,
        paymentAccountId: Number(account.id),
        paymentId: pendingPayment?.id,
        paymentMethod: account.type === "cash" ? "cash" : "bank",
        referenceNo: paymentReference.trim() || undefined,
      });
    },
    onError: (error: Error) => toast.error(error.message),
    onSuccess: async () => {
      toast.success("Purchase payment completed");
      setPaymentReference("");
      await refreshPurchase();
    },
  });
  const completeRefund = useMutation({
    mutationFn: async () => {
      const account = selectedAccount();
      if (!refundPending) throw new Error("No refund is waiting");
      return orpc.purchaseLifecycle.completeRefund.call({
        amount:
          Number(refundPending.amount) -
          Number(refundPending.refundedAmount ?? 0),
        idempotencyKey: crypto.randomUUID(),
        paymentAccountId: Number(account.id),
        paymentId: refundPending.id,
        referenceNo: paymentReference.trim() || undefined,
      });
    },
    onError: (error: Error) => toast.error(error.message),
    onSuccess: async () => {
      toast.success("Purchase refund completed");
      setPaymentReference("");
      await refreshPurchase();
    },
  });
  const returnPurchase = useMutation({
    mutationFn: () => orpc.purchaseLifecycle.returnPurchase.call({ orderId }),
    onError: (error: Error) => toast.error(error.message),
    onSuccess: async () => {
      toast.success("Purchase returned and accounting reversed");
      await refreshPurchase();
    },
  });
  const approveRefund = useMutation({
    mutationFn: () =>
      orpc.purchaseLifecycle.approveRefund.call({
        paymentId: refundPending!.id,
      }),
    onError: (error: Error) => toast.error(error.message),
    onSuccess: async () => {
      toast.success("Refund approved");
      await refreshPurchase();
    },
  });
  const processRefund = useMutation({
    mutationFn: () =>
      orpc.purchaseLifecycle.processRefund.call({
        paymentId: refundPending!.id,
      }),
    onError: (error: Error) => toast.error(error.message),
    onSuccess: async () => {
      toast.success("Refund marked as processing");
      await refreshPurchase();
    },
  });

  if (detailQuery.isLoading) return <PurchaseHistoryDetailSkeleton />;
  if (detailQuery.isError || !detail) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-4 px-4 py-6 sm:px-6">
        <Button asChild size="sm" variant="outline">
          <Link href={backHref}>
            <ArrowLeft /> Back
          </Link>
        </Button>
        <EmptyHistory message="This purchase could not be found." />
      </div>
    );
  }

  const { order, summary, supplier } = detail;
  const charges = purchaseCharges(order);
  const dueAmount = Number(order.dueAmount ?? 0);
  const closed = ["cancelled", "returned"].includes(order.status);
  const canPay = dueAmount > 0 && !closed;
  const canReturn =
    !closed && order.items.some((item) => Number(item.receivedQty ?? 0) > 0);
  const refundStage = summary.refundStage;
  const paymentPending =
    completePayment.isPending ||
    completeRefund.isPending ||
    approveRefund.isPending ||
    processRefund.isPending;

  const returnButton = canReturn ? (
    <Button
      disabled={returnPurchase.isPending}
      onClick={() => returnPurchase.mutate()}
      variant="outline"
    >
      {returnPurchase.isPending ? (
        <Loader2 className="animate-spin" />
      ) : (
        <RotateCcw />
      )}
      Return Purchase
    </Button>
  ) : null;

  return (
    <div className="min-h-full bg-background">
      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button asChild size="icon" variant="ghost">
              <Link aria-label="Back to purchase history" href={backHref}>
                <ArrowLeft />
              </Link>
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold">
                Purchase{" "}
                <span className="font-mono text-lg">{order.orderNumber}</span>
              </h1>
              <p className="truncate text-sm text-muted-foreground">
                {supplier.name} · {historyDateTime(order.createdAt)}
              </p>
            </div>
          </div>
          {returnButton ? (
            <div className="hidden sm:block">{returnButton}</div>
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 sm:px-6">
        <section className="space-y-4 border-b pb-6">
          <div className="flex items-baseline justify-end gap-2">
            <span className="text-xs font-semibold uppercase text-muted-foreground">
              Amount
            </span>
            <span className="text-2xl font-bold tabular-nums">
              {historyMoney(charges.grandTotal)}
            </span>
          </div>
          <dl className="grid gap-x-4 gap-y-4 sm:grid-cols-2 md:grid-cols-3">
            <Field label="Supplier">
              {supplier.name}
              {supplier.phone ? (
                <span className="block text-xs text-muted-foreground">
                  {supplier.phone}
                </span>
              ) : null}
            </Field>
            <Field label="PO / Order No">
              <span className="font-mono">{order.orderNumber}</span>
            </Field>
            <Field label="Date">{historyDateTime(order.createdAt)}</Field>
            <Field label="Payment Method">
              {order.paymentMethod
                ? (PAYMENT_METHODS[order.paymentMethod] ??
                  historyLabel(order.paymentMethod))
                : "—"}
            </Field>
            <Field label="Purchase Status">
              <StatusBadge value={summary.purchaseStatus} />
            </Field>
            <Field label="Payment Status">
              <StatusBadge value={summary.paymentStatus} />
            </Field>
            <Field label="Received">
              {order.receivedAt
                ? historyDateTime(order.receivedAt)
                : "Not received yet"}
            </Field>
          </dl>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">Items</h2>
            <p className="text-sm text-muted-foreground">
              A quantity in brackets is what you ordered before the supplier
              changed it.
            </p>
          </div>
          <div className="overflow-x-auto rounded-md border">
            <Table className="min-w-[640px]">
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="text-xs uppercase">ID</TableHead>
                  <TableHead className="text-xs uppercase">Product</TableHead>
                  <TableHead className="text-xs uppercase">Variant</TableHead>
                  <TableHead className="text-right text-xs uppercase">
                    Qty
                  </TableHead>
                  <TableHead className="text-right text-xs uppercase">
                    Received
                  </TableHead>
                  <TableHead className="text-right text-xs uppercase">
                    Rate
                  </TableHead>
                  <TableHead className="text-right text-xs uppercase">
                    Value
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.items.map((item) => {
                  const ordered = Number(item.quantity ?? 0);
                  const approved = Number(item.modifiedQty ?? item.quantity);
                  const rate = Number(
                    item.modifiedUnitPrice ?? item.unitPrice ?? 0,
                  );
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.variant?.sku ?? "—"}
                      </TableCell>
                      <TableCell className="font-medium">
                        {item.productName}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {item.productSize || item.variant?.unitLabel || "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {quantity(approved)}
                        {approved !== ordered ? (
                          <span
                            className="text-muted-foreground"
                            title="Ordered quantity"
                          >
                            {" "}
                            ({quantity(ordered)})
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {quantity(item.receivedQty)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {historyMoney(rate)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {historyMoney(approved * rate)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </section>

        <section className="grid gap-6 border-y py-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-5">
            <div className="space-y-1.5">
              <Label>Note</Label>
              <div className="min-h-20 rounded-md border px-3 py-2 text-sm">
                {order.customerNote || order.adminNote ? (
                  <dl className="space-y-2">
                    {order.customerNote ? (
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Your note
                        </dt>
                        <dd>{order.customerNote}</dd>
                      </div>
                    ) : null}
                    {order.adminNote ? (
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Supplier note
                        </dt>
                        <dd>{order.adminNote}</dd>
                      </div>
                    ) : null}
                  </dl>
                ) : (
                  <span className="text-muted-foreground">
                    No notes on this purchase.
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="space-y-3 rounded-md bg-muted/30 p-4 text-sm">
            <Total label="Subtotal" value={charges.subtotal} />
            <Total
              label={`Discount${charges.discountPercent}`}
              value={-charges.discount || 0}
            />
            <Total label="VAT" value={charges.vat} />
            <Total label="Delivery Charge" value={charges.deliveryCharge} />
            <Total label="Other Charge" value={charges.otherCharge} />
            <div className="border-t pt-3">
              <Total bold label="Grand Total" value={charges.grandTotal} />
            </div>
            <div className="space-y-3 border-t pt-3">
              <Total label="Total Value" value={Number(summary.total)} />
              <Total label="Paid Amount" value={Number(summary.paidAmount)} />
              <Total
                bold
                className={dueAmount > 0 ? "text-amber-700" : "text-emerald-700"}
                label="Due Amount"
                value={dueAmount}
              />
              <Total
                label="Return Amount"
                value={Number(summary.returnAmount ?? 0)}
              />
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <div className="grid grid-cols-2 gap-1 rounded-md border bg-muted/30 p-1 sm:grid-cols-4">
            {recordTabs.map((option) => {
              const Icon = option.icon;
              return (
                <Button
                  className="gap-2"
                  key={option.value}
                  onClick={() => setTab(option.value)}
                  size="sm"
                  variant={tab === option.value ? "default" : "ghost"}
                >
                  <Icon className="size-4" />
                  {option.label}
                </Button>
              );
            })}
          </div>

          {tab === "activity" ? (
            detail.purchaseHistory.length ? (
              <div className="divide-y rounded-md border">
                {detail.purchaseHistory.map((event) => (
                  <div
                    className="grid gap-2 p-4 sm:grid-cols-[170px_1fr_auto]"
                    key={event.id}
                  >
                    <span className="text-xs text-muted-foreground">
                      {historyDateTime(event.occurredAt)}
                    </span>
                    <div>
                      <p className="font-medium">
                        {event.description ||
                          historyLabel(event.toState ?? event.eventType)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {historyLabel(event.category)} history
                      </p>
                    </div>
                    <StatusBadge value={event.toState ?? event.eventType} />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyHistory message="No purchase events have been recorded." />
            )
          ) : tab === "payment" ? (
            <div className="space-y-4">
              {canPay || refundPending ? (
                <div className="grid gap-4 rounded-md border bg-muted/20 p-4 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
                  <div className="space-y-1.5">
                    <Label htmlFor="purchase-payment-amount">Amount</Label>
                    <Input
                      disabled={Boolean(refundPending)}
                      id="purchase-payment-amount"
                      inputMode="decimal"
                      onChange={(event) => setPaymentAmount(event.target.value)}
                      type="number"
                      value={
                        refundPending
                          ? String(
                              Number(refundPending.amount) -
                                Number(refundPending.refundedAmount ?? 0),
                            )
                          : paymentAmount
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Cash or Bank account</Label>
                    <Select
                      onValueChange={setPaymentAccountId}
                      value={paymentAccountId}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select account" />
                      </SelectTrigger>
                      <SelectContent>
                        {paymentAccounts.map((account) => (
                          <SelectItem key={account.id} value={account.id}>
                            {account.name} ({historyMoney(account.balance)})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="purchase-payment-reference">
                      Reference
                    </Label>
                    <Input
                      id="purchase-payment-reference"
                      onChange={(event) =>
                        setPaymentReference(event.target.value)
                      }
                      placeholder="Optional reference"
                      value={paymentReference}
                    />
                  </div>
                  {refundPending && refundStage === "refund_processed" ? (
                    <Button
                      disabled={paymentPending || !paymentAccountId}
                      onClick={() => completeRefund.mutate()}
                    >
                      {completeRefund.isPending ? (
                        <Loader2 className="animate-spin" />
                      ) : null}
                      Complete Refund
                    </Button>
                  ) : refundPending && refundStage === "refund_approved" ? (
                    <Button
                      disabled={paymentPending}
                      onClick={() => processRefund.mutate()}
                    >
                      {processRefund.isPending ? (
                        <Loader2 className="animate-spin" />
                      ) : null}
                      Process Refund
                    </Button>
                  ) : refundPending ? (
                    <Button
                      disabled={paymentPending}
                      onClick={() => approveRefund.mutate()}
                    >
                      {approveRefund.isPending ? (
                        <Loader2 className="animate-spin" />
                      ) : null}
                      Approve Refund
                    </Button>
                  ) : (
                    <Button
                      disabled={paymentPending || !paymentAccountId}
                      onClick={() => completePayment.mutate()}
                    >
                      {completePayment.isPending ? (
                        <Loader2 className="animate-spin" />
                      ) : null}
                      {pendingPayment ? "Complete Payment" : "Pay Due"}
                    </Button>
                  )}
                </div>
              ) : null}

              {detail.paymentHistory.length ? (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Purpose</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead>Reference</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Due after</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.paymentHistory.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell>{historyDateTime(row.createdAt)}</TableCell>
                          <TableCell>{historyLabel(row.purchasePurpose)}</TableCell>
                          <TableCell>{historyLabel(row.method)}</TableCell>
                          <TableCell>
                            {row.referenceNo ?? row.transactionId ?? "—"}
                          </TableCell>
                          <TableCell>
                            <StatusBadge value={row.status} />
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {historyMoney(row.dueAfter)}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {historyMoney(row.amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <EmptyHistory message="No payment has been recorded for this purchase." />
              )}
            </div>
          ) : tab === "inventory" ? (
            detail.inventoryHistory.length ? (
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Variant</TableHead>
                      <TableHead className="text-right">Quantity</TableHead>
                      <TableHead className="text-right">Unit cost</TableHead>
                      <TableHead className="text-right">Total cost</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.inventoryHistory.map((movement) => (
                      <TableRow key={movement.id}>
                        <TableCell>
                          {historyDateTime(movement.occurredAt)}
                        </TableCell>
                        <TableCell>{historyLabel(movement.reason)}</TableCell>
                        <TableCell>#{movement.variantId}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {quantity(movement.quantity)} {movement.unit}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {historyMoney(movement.unitCost)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {historyMoney(movement.totalCost)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <EmptyHistory message="Inventory is recognized only after products are received." />
            )
          ) : detail.accountingHistory.length ? (
            <div className="space-y-3">
              {detail.accountingHistory.map((entry) => (
                <section className="rounded-md border" key={entry.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 p-3">
                    <div>
                      <p className="font-semibold">{entry.journalNumber}</p>
                      <p className="text-xs text-muted-foreground">
                        {entry.memo}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {historyDateTime(entry.postedAt)}
                    </span>
                  </div>
                  <div className="divide-y">
                    {entry.lines.map((line) => (
                      <div
                        className="grid grid-cols-[1fr_auto_auto] gap-4 px-3 py-2 text-sm"
                        key={line.id}
                      >
                        <span>
                          {line.accountName ??
                            line.memo ??
                            `Account #${line.financeAccountId}`}
                        </span>
                        <span>Debit {historyMoney(line.debit)}</span>
                        <span>Credit {historyMoney(line.credit)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <EmptyHistory message="No accounting journal has been posted for this purchase." />
          )}
        </section>

        {returnButton ? (
          <div className="flex flex-col pb-8 sm:hidden">{returnButton}</div>
        ) : null}
      </main>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{children}</dd>
    </div>
  );
}

function Total({
  bold,
  className,
  label,
  value,
}: {
  bold?: boolean;
  className?: string;
  label: string;
  value: number;
}) {
  return (
    <div
      className={cn(
        "flex justify-between gap-4",
        bold && "text-base font-bold",
        className,
      )}
    >
      <span>{label}</span>
      <span className="tabular-nums">{historyMoney(value)}</span>
    </div>
  );
}

function PurchaseHistoryDetailSkeleton() {
  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 sm:px-6">
      <Skeleton className="h-10 w-64" />
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton className="h-12" key={index} />
        ))}
      </div>
      <Skeleton className="h-48" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Skeleton className="h-32" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}
