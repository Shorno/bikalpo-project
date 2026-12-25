"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import {
  LIST_PAGE_SIZE,
  ListFooter,
} from "@/components/features/lists/list-footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIsMobile } from "@/hooks/use-mobile";
import { shortPartyId, wholeTaka } from "@/lib/phone-list";
import { orpc } from "@/utils/orpc";
import { PayButton } from "./supplier-detail-view";
import { SupplierPayDialog } from "./supplier-pay-dialog";
import { SUPPLIER_PORTALS, type SupplierPortal } from "./supplier-portal";

type Method = "cash" | "bank" | "mobile_banking";
type PayableSupplier = Awaited<
  ReturnType<typeof orpc.supplierPayment.getPayableSummary.call>
>["suppliers"][number];

const SUPPLIERS_HREF: Record<SupplierPortal, string> = {
  shop: "/dashboard/suppliers",
  warehouse: "/warehouse/dashboard/suppliers",
};

const money = (value: number | string) =>
  `৳ ${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const shortDate = (value: string, isMobile: boolean) =>
  new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: isMobile ? "2-digit" : "numeric",
  });

/**
 * Finance > Payable for the retailer and the wholesaler, with the client's
 * columns (Finance.pdf part 3): ID, Supplier Name, Date, Amount, Action. Date
 * is the oldest unpaid bill's. Suppliers added by hand and wholesalers ordered
 * from on the platform are both here. The name opens the supplier's page,
 * where the bills and payments are.
 */
export function PayableView({ portal }: { portal: SupplierPortal }) {
  const isMobile = useIsMobile();
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState<PayableSupplier | null>(null);
  /** A wholesaler is paid order by order, as on its supplier page. */
  const payingOrders = paying?.kind === "connected" ? paying.orders : [];
  const list = useQuery(
    orpc.supplierPayment.getPayableSummary.queryOptions({}),
  );
  const suppliers = list.data?.suppliers ?? [];
  const totalPages = Math.max(1, Math.ceil(suppliers.length / LIST_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = suppliers.slice(
    (currentPage - 1) * LIST_PAGE_SIZE,
    currentPage * LIST_PAGE_SIZE,
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <h1 className="text-xl font-bold tracking-tight">Accounts Payable</h1>

      <Card className="py-4 sm:py-5">
        <CardContent className="px-4 sm:px-6">
          <p className="text-sm text-muted-foreground">You owe suppliers</p>
          {list.data ? (
            <>
              <p className="text-3xl font-bold text-orange-600 tabular-nums">
                {money(list.data.totalPayable)}
              </p>
              <p className="text-sm text-muted-foreground">
                {suppliers.length.toLocaleString("en-IN")} supplier
                {suppliers.length === 1 ? "" : "s"}
              </p>
            </>
          ) : (
            <Skeleton className="mt-1 h-14 w-44" />
          )}
        </CardContent>
      </Card>

      <section
        aria-label="Suppliers you owe"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <Table className="table-fixed text-xs sm:table-auto sm:text-sm [&_td]:px-1 sm:[&_td]:px-3 [&_th]:px-1 sm:[&_th]:px-3">
          <colgroup>
            <col className="w-[20%] sm:w-auto" />
            <col className="w-[22%] sm:w-auto" />
            <col className="w-[21%] sm:w-auto" />
            <col className="w-[26%] sm:w-auto" />
            <col className="w-[11%] sm:w-auto" />
          </colgroup>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>ID</TableHead>
              <TableHead>
                <span className="hidden sm:inline">Supplier </span>Name
              </TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">
                {isMobile ? <span className="sr-only">Action</span> : "Action"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isLoading ? (
              [1, 2, 3].map((line) => (
                <TableRow key={line}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : list.isError || rows.length === 0 ? (
              <TableRow>
                <TableCell
                  className="h-24 whitespace-normal text-center text-muted-foreground"
                  colSpan={5}
                >
                  {list.isError ? (
                    <>
                      Payable could not be loaded.{" "}
                      <Button
                        className="h-auto p-0"
                        onClick={() => list.refetch()}
                        variant="link"
                      >
                        Try again
                      </Button>
                    </>
                  ) : (
                    "You owe no supplier."
                  )}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-normal text-muted-foreground tabular-nums sm:whitespace-nowrap">
                    {(isMobile && row.code
                      ? shortPartyId(row.code)
                      : row.code) ?? "—"}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <Link
                      className="line-clamp-2 font-medium hover:underline"
                      href={`${SUPPLIERS_HREF[portal]}/${encodeURIComponent(row.id)}`}
                    >
                      {row.name}
                    </Link>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {row.dueSince ? shortDate(row.dueSince, isMobile) : "—"}
                  </TableCell>
                  <TableCell className="text-right font-semibold text-orange-600 tabular-nums">
                    {isMobile
                      ? wholeTaka(Number(row.currentPayable))
                      : money(row.currentPayable)}
                  </TableCell>
                  <TableCell className="text-right">
                    {isMobile ? (
                      <PayButton
                        label={row.name}
                        onClick={() => setPaying(row)}
                      />
                    ) : (
                      <Button
                        aria-label={`Pay ${row.name}`}
                        className="h-8"
                        onClick={() => setPaying(row)}
                        size="sm"
                        type="button"
                      >
                        Pay
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <ListFooter
          noun="supplier"
          onPageChange={setPage}
          page={currentPage}
          total={suppliers.length}
        />
      </section>

      {paying?.kind === "manual" ? (
        <PayDialog
          key={paying.id}
          onClose={() => setPaying(null)}
          supplier={paying}
        />
      ) : null}
      {/* The oldest order first; the supplier's page can pay any of them. */}
      <SupplierPayDialog
        supplierKind="connected"
        supplierName={paying?.name ?? ""}
        purchases={payingOrders}
        purchaseId={payingOrders[0]?.id ?? null}
        onClose={() => setPaying(null)}
        onPaid={() => {
          for (const queryKey of [
            orpc.supplierPayment.key(),
            orpc.finance.key(),
            [SUPPLIER_PORTALS[portal].queryRoot, "supplierPage"],
          ]) {
            void queryClient.invalidateQueries({ queryKey });
          }
        }}
      />
    </div>
  );
}

/** Pays the oldest bills first; the money leaves the chosen method. */
function PayDialog({
  onClose,
  supplier,
}: {
  onClose: () => void;
  supplier: PayableSupplier;
}) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<Method>("cash");
  const [referenceNo, setReferenceNo] = useState("");
  const pay = useMutation(
    orpc.supplierPayment.paySupplier.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSuccess: (result) => {
        toast.success(result.message);
        void queryClient.invalidateQueries({
          queryKey: orpc.supplierPayment.key(),
        });
        void queryClient.invalidateQueries({ queryKey: orpc.finance.key() });
        onClose();
      },
    }),
  );
  const due = Number(supplier.currentPayable);
  const value = Number(amount) || 0;

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pay {supplier.name}</DialogTitle>
          <DialogDescription>
            You owe {money(due)}. The oldest bills are paid first.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (value <= 0 || value > due || pay.isPending) return;
            pay.mutate({
              amount,
              paymentMethod,
              referenceNo: referenceNo.trim() || undefined,
              supplierId: Number(supplier.id),
            });
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="payable-amount">Amount (৳) *</Label>
            <Input
              aria-invalid={value > due || undefined}
              id="payable-amount"
              inputMode="decimal"
              max={due}
              min="0.01"
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              required
              step="0.01"
              type="number"
              value={amount}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="payable-method">Payment Method *</Label>
            <Select
              onValueChange={(next) => setPaymentMethod(next as Method)}
              value={paymentMethod}
            >
              <SelectTrigger className="w-full" id="payable-method">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="bank">Bank Transfer</SelectItem>
                <SelectItem value="mobile_banking">Mobile Banking</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="payable-reference">Reference No (Optional)</Label>
            <Input
              id="payable-reference"
              maxLength={100}
              onChange={(event) => setReferenceNo(event.target.value)}
              value={referenceNo}
            />
          </div>
          <DialogFooter>
            <Button onClick={onClose} type="button" variant="outline">
              Cancel
            </Button>
            <Button disabled={value <= 0 || pay.isPending} type="submit">
              {pay.isPending ? <Loader2 className="animate-spin" /> : null}
              Pay Supplier
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
