"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BackLink } from "@/components/navigation/back-link";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-mobile";
import { orpc } from "@/utils/orpc";

type LineState = Record<number, string>;

function money(value: number) {
  return `৳${(Number.isFinite(value) ? value : 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

export function SellerBuyerReturnForm({ returnId }: { returnId: number }) {
  const isMobile = useIsMobile();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [lines, setLines] = useState<LineState>({});
  const [rejectReason, setRejectReason] = useState("");
  const [settlement, setSettlement] = useState<"refund" | "adjust">("adjust");
  // The client's form: Adjust starts at 0 and Amount = Subtotal − Adjust.
  const [adjust, setAdjust] = useState("0");

  const detail = useQuery(
    orpc.warehouse.getBuyerReturnRequestForSeller.queryOptions({
      input: { returnId },
    }),
  );

  useEffect(() => {
    if (!detail.data) return;
    const next: LineState = {};
    for (const line of detail.data.lines) {
      next[line.orderItemId] = line.returnQty > 0 ? String(line.returnQty) : "";
    }
    setLines(next);
    const settled = detail.data.settlementAmount;
    if (settled != null) {
      setAdjust(String(Math.max(0, detail.data.totalAmount - settled)));
    }
  }, [detail.data]);

  const subtotal = useMemo(() => {
    if (!detail.data) return 0;
    return detail.data.lines.reduce((sum, line) => {
      const qty = Number(lines[line.orderItemId] || 0);
      if (!qty) return sum;
      return sum + qty * Number(line.unitPrice);
    }, 0);
  }, [detail.data, lines]);

  const adjustAmount = Math.min(Math.max(Number(adjust) || 0, 0), subtotal);
  const amountDue = Math.round((subtotal - adjustAmount) * 100) / 100;

  const invalidate = async () => {
    await queryClient.invalidateQueries({
      queryKey: orpc.warehouse.getOwnerReturns.key(),
    });
    await queryClient.invalidateQueries({
      queryKey: orpc.warehouse.listPendingBuyerReturns.key(),
    });
    await detail.refetch();
  };

  const accept = useMutation({
    mutationFn: () =>
      orpc.warehouse.acceptBuyerReturn.call({
        returnId,
        lines: (detail.data?.lines ?? []).map((line) => ({
          orderItemId: line.orderItemId,
          returnQty: Number(lines[line.orderItemId] || 0),
        })),
      }),
    onSuccess: async () => {
      toast.success("Return accepted");
      await invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const reject = useMutation({
    mutationFn: () =>
      orpc.warehouse.rejectBuyerReturn.call({
        returnId,
        reason: rejectReason.trim(),
      }),
    onSuccess: async () => {
      toast.success("Return rejected");
      await invalidate();
      router.push("/dashboard/sales-returns");
    },
    onError: (error) => toast.error(error.message),
  });

  const collect = useMutation({
    mutationFn: () => orpc.warehouse.collectBuyerReturn.call({ returnId }),
    onSuccess: async () => {
      toast.success("Goods collected");
      await invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const settle = useMutation({
    mutationFn: () =>
      orpc.warehouse.settleBuyerReturn.call({
        returnId,
        settlement,
        amount: amountDue,
      }),
    onSuccess: async () => {
      toast.success("Settlement saved");
      await invalidate();
      router.push("/dashboard/sales-returns");
    },
    onError: (error) => toast.error(error.message),
  });

  const data = detail.data;
  const pending =
    accept.isPending ||
    reject.isPending ||
    collect.isPending ||
    settle.isPending;

  if (detail.isLoading || !data) {
    return <p className="text-sm text-muted-foreground">Loading return…</p>;
  }

  const canEditLines = data.canAccept;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 pb-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <BackLink href="/dashboard/sales-returns">Sales returns</BackLink>
          <h1 className="mt-2 text-xl font-semibold">{data.returnNumber}</h1>
          <p className="text-sm text-muted-foreground">{data.buyer.name}</p>
        </div>
        <p className="text-right text-sm font-semibold tabular-nums">
          Amount
          <span className="mt-0.5 block text-lg">{money(subtotal)}</span>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Name</Label>
          <Input value={data.buyer.name} readOnly />
        </div>
        <div className="space-y-2">
          <Label>Date</Label>
          <Input
            value={new Date(`${data.returnDate}T00:00:00`).toLocaleDateString(
              "en-GB",
            )}
            readOnly
          />
        </div>
        <div className="space-y-2">
          <Label>Return from</Label>
          <Input
            value={
              data.reference.kind === "invoice"
                ? `Invoice ${data.reference.invoiceNumber}`
                : data.reference.kind === "order"
                  ? `Order ${data.reference.orderNumber}`
                  : "No reference"
            }
            readOnly
          />
        </div>
        <div className="space-y-2">
          <Label>Return Ref</Label>
          <Input value={data.returnRef} readOnly />
        </div>
        <div className="space-y-2">
          <Label>Reason</Label>
          <Input value={data.reason} readOnly />
        </div>
      </div>

      <h2 className="text-sm font-semibold">Item Entry</h2>
      <div className="overflow-hidden rounded-lg border">
        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? (
            <colgroup>
              <col className="w-[48%]" />
              <col className="w-[18%]" />
              <col className="w-[34%]" />
            </colgroup>
          ) : null}
          {isMobile ? (
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Product</TableHead>
                <TableHead>Size</TableHead>
                <TableHead className="text-right">Return</TableHead>
              </TableRow>
            </TableHeader>
          ) : (
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Product ID</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Variant</TableHead>
                <TableHead className="text-right">Order</TableHead>
                <TableHead className="text-right w-24">Return</TableHead>
              </TableRow>
            </TableHeader>
          )}
          <TableBody>
            {data.lines.map((line) => (
              <TableRow key={line.orderItemId}>
                {!isMobile ? (
                  <>
                    <TableCell className="font-mono text-xs">
                      {line.productCode ?? "—"}
                    </TableCell>
                    <TableCell>{line.productName}</TableCell>
                    <TableCell>{line.variantLabel}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {line.orderedQty}
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        className="ml-auto h-9 w-20 text-right"
                        value={lines[line.orderItemId] ?? ""}
                        onChange={(event) =>
                          setLines((prev) => ({
                            ...prev,
                            [line.orderItemId]: event.target.value,
                          }))
                        }
                        readOnly={!canEditLines}
                        inputMode="numeric"
                      />
                    </TableCell>
                  </>
                ) : (
                  <>
                    <TableCell className="whitespace-normal align-top">
                      <p className="font-medium">{line.productName}</p>
                      <p className="tabular-nums text-muted-foreground">
                        {line.productCode ?? "—"}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-normal align-top">
                      {line.variantLabel}
                    </TableCell>
                    <TableCell className="text-right align-top">
                      <Input
                        className="ml-auto h-9 w-16 text-right"
                        value={lines[line.orderItemId] ?? ""}
                        onChange={(event) =>
                          setLines((prev) => ({
                            ...prev,
                            [line.orderItemId]: event.target.value,
                          }))
                        }
                        readOnly={!canEditLines}
                        inputMode="numeric"
                      />
                      <p className="mt-1 text-muted-foreground">
                        Ordered – {line.orderedQty}
                      </p>
                    </TableCell>
                  </>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {data.notes ? (
        <p className="text-sm">
          <span className="font-medium">Note:</span> {data.notes}
        </p>
      ) : null}
      {/* The buyer's attachment from Create Return. */}
      {data.attachments.length > 0 ? (
        <p className="flex flex-wrap gap-3 text-sm">
          <span className="font-medium">Attachment:</span>
          {data.attachments.map((url, index) => (
            <a
              key={url}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline"
            >
              {data.attachments.length > 1
                ? `View attachment ${index + 1}`
                : "View attachment"}
            </a>
          ))}
        </p>
      ) : null}

      <div className="rounded-lg border bg-card px-4 py-3 space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">Subtotal</span>
          <span className="font-semibold tabular-nums">{money(subtotal)}</span>
        </div>
        {data.canSettle || data.settlement ? (
          <>
            <div className="grid gap-3 sm:grid-cols-[1fr_8rem] items-end">
              <div className="space-y-2">
                <Label>Settle by</Label>
                <Select
                  value={data.settlement ?? settlement}
                  onValueChange={(value) =>
                    setSettlement(value as "refund" | "adjust")
                  }
                  disabled={!data.canSettle}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="refund">Refund</SelectItem>
                    <SelectItem value="adjust">Balance Adjust</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="return-adjust">Adjust</Label>
                <Input
                  id="return-adjust"
                  inputMode="decimal"
                  className="text-right"
                  value={adjust}
                  onChange={(event) => setAdjust(event.target.value)}
                  readOnly={!data.canSettle}
                />
              </div>
            </div>
            <div className="flex items-center justify-between border-t pt-2 text-sm font-semibold">
              <span>Amount</span>
              <span className="tabular-nums">{money(amountDue)}</span>
            </div>
            {data.settlement && data.adminNotes ? (
              <p className="text-sm text-muted-foreground">{data.adminNotes}</p>
            ) : null}
          </>
        ) : null}
      </div>

      <footer className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <Button variant="outline" asChild>
          <Link href="/dashboard/sales-returns">Back</Link>
        </Button>
        {data.canReject ? (
          <div className="flex flex-1 flex-wrap items-end gap-2 sm:justify-end">
            <Textarea
              placeholder="Rejection reason"
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              rows={1}
              className="min-w-[12rem] flex-1"
            />
            <Button
              variant="destructive"
              disabled={pending || rejectReason.trim().length < 3}
              onClick={() => reject.mutate()}
            >
              Reject
            </Button>
          </div>
        ) : null}
        {data.canAccept ? (
          <Button disabled={pending} onClick={() => accept.mutate()}>
            {accept.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : null}
            Accept
          </Button>
        ) : null}
        {data.canCollect ? (
          <Button disabled={pending} onClick={() => collect.mutate()}>
            {collect.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : null}
            Collect
          </Button>
        ) : null}
        {data.canSettle ? (
          <Button disabled={pending} onClick={() => settle.mutate()}>
            {settle.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : null}
            Save settlement
          </Button>
        ) : null}
      </footer>
    </div>
  );
}
