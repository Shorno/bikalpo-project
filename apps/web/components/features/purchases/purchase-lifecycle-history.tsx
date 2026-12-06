"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Eye, Loader2, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { orpc } from "@/utils/orpc";

const badgeStyles: Record<string, string> = {
  accepted: "border-blue-200 bg-blue-50 text-blue-700",
  cancelled: "border-red-200 bg-red-50 text-red-700",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  fully_paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
  recognized: "border-emerald-200 bg-emerald-50 text-emerald-700",
  received: "border-emerald-200 bg-emerald-50 text-emerald-700",
  not_recognized: "border-gray-200 bg-gray-50 text-gray-600",
  outstanding: "border-amber-200 bg-amber-50 text-amber-700",
  partially_paid: "border-blue-200 bg-blue-50 text-blue-700",
  partially_received: "border-amber-200 bg-amber-50 text-amber-700",
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  refund_pending: "border-orange-200 bg-orange-50 text-orange-700",
  refunded: "border-purple-200 bg-purple-50 text-purple-700",
  returned: "border-purple-200 bg-purple-50 text-purple-700",
  submitted: "border-gray-200 bg-gray-50 text-gray-700",
  unpaid: "border-red-200 bg-red-50 text-red-700",
};

export function historyMoney(value: string | number | null | undefined) {
  return `৳${Number(value ?? 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function historyLabel(value: string | null | undefined) {
  return (value ?? "unknown")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function historyDateTime(value: string | Date | null | undefined) {
  if (!value) return "Not recorded";
  return new Date(value).toLocaleString("en-BD", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function StatusBadge({ value }: { value: string }) {
  return (
    <Badge
      className={
        badgeStyles[value] ?? "border-gray-200 bg-gray-50 text-gray-700"
      }
      variant="outline"
    >
      {historyLabel(value)}
    </Badge>
  );
}

export function EmptyHistory({ message }: { message: string }) {
  return (
    <div className="flex min-h-48 items-center justify-center border border-dashed p-6 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

export function PurchaseLifecycleHistory({
  description = "Track purchase, payment, inventory, and accounting states separately.",
  title = "Purchase History",
  detailBase,
}: {
  description?: string;
  title?: string;
  /** Each purchase opens at `${detailBase}/${id}`. */
  detailBase: string;
}) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const historyQuery = useQuery({
    queryFn: () =>
      orpc.purchaseLifecycle.getHistory.call({
        limit: 20,
        page,
        search: search.trim() || undefined,
        status: status === "all" ? undefined : (status as any),
      }),
    queryKey: ["purchase-lifecycle-history", page, search, status],
  });
  const data = historyQuery.data as any;
  const purchases = data?.purchases ?? [];

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold tracking-normal text-foreground">
          {title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </header>

      <section className="grid gap-3 border bg-background p-4 md:grid-cols-[minmax(0,1fr)_220px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search purchase number"
            value={search}
          />
        </div>
        <Select
          onValueChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          value={status}
        >
          <SelectTrigger>
            <SelectValue placeholder="All purchase states" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All purchase states</SelectItem>
            <SelectItem value="submitted">Submitted</SelectItem>
            <SelectItem value="accepted">Accepted</SelectItem>
            <SelectItem value="partially_received">
              Partially received
            </SelectItem>
            <SelectItem value="received">Received</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
            <SelectItem value="returned">Returned</SelectItem>
          </SelectContent>
        </Select>
      </section>

      {historyQuery.isLoading ? (
        <div className="flex min-h-72 items-center justify-center border">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : historyQuery.isError ? (
        <EmptyHistory message="Purchase history could not be loaded. Try again after checking the server." />
      ) : purchases.length === 0 ? (
        <EmptyHistory message="No purchases match the selected filters." />
      ) : (
        <>
          <div className="hidden overflow-x-auto border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Purchase</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Purchase</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Inventory</TableHead>
                  <TableHead>Financial</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="w-14">
                    <span className="sr-only">View</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {purchases.map((purchase: any) => (
                  <TableRow
                    className="cursor-pointer"
                    key={purchase.id}
                    onClick={() => router.push(`${detailBase}/${purchase.id}`)}
                  >
                    <TableCell className="font-semibold">
                      {purchase.orderNumber}
                    </TableCell>
                    <TableCell>{purchase.sellerName}</TableCell>
                    <TableCell>{historyDateTime(purchase.createdAt)}</TableCell>
                    <TableCell>
                      <StatusBadge value={purchase.purchaseStatus} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge value={purchase.paymentStatus} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge value={purchase.inventoryStatus} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge value={purchase.financialStatus} />
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {historyMoney(purchase.total)}
                    </TableCell>
                    <TableCell>
                      <Button
                        asChild
                        onClick={(event) => event.stopPropagation()}
                        size="icon"
                        variant="outline"
                      >
                        <Link
                          aria-label={`View ${purchase.orderNumber}`}
                          href={`${detailBase}/${purchase.id}`}
                        >
                          <Eye className="size-4" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="grid gap-3 md:hidden">
            {purchases.map((purchase: any) => (
              <article className="border bg-background p-4" key={purchase.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{purchase.orderNumber}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {purchase.sellerName}
                    </p>
                  </div>
                  <Button asChild size="icon" variant="outline">
                    <Link
                      aria-label={`View ${purchase.orderNumber}`}
                      href={`${detailBase}/${purchase.id}`}
                    >
                      <Eye className="size-4" />
                    </Link>
                  </Button>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="mb-1 text-muted-foreground">Purchase</p>
                    <StatusBadge value={purchase.purchaseStatus} />
                  </div>
                  <div>
                    <p className="mb-1 text-muted-foreground">Payment</p>
                    <StatusBadge value={purchase.paymentStatus} />
                  </div>
                  <div>
                    <p className="mb-1 text-muted-foreground">Inventory</p>
                    <StatusBadge value={purchase.inventoryStatus} />
                  </div>
                  <div>
                    <p className="mb-1 text-muted-foreground">Financial</p>
                    <StatusBadge value={purchase.financialStatus} />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t pt-3 text-sm">
                  <span className="text-muted-foreground">
                    {historyDateTime(purchase.createdAt)}
                  </span>
                  <span className="font-semibold">{historyMoney(purchase.total)}</span>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {data?.pagination && data.pagination.pages > 1 ? (
        <div className="flex items-center justify-between border-t pt-4">
          <p className="text-sm text-muted-foreground">
            Page {data.pagination.page} of {data.pagination.pages}
          </p>
          <div className="flex gap-2">
            <Button
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
              size="icon"
              variant="outline"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              disabled={page >= data.pagination.pages}
              onClick={() => setPage((value) => value + 1)}
              size="icon"
              variant="outline"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
