"use client";

import { format } from "date-fns";
import { Eye } from "lucide-react";
import { useState } from "react";
import { ListFooter } from "@/components/features/lists/list-footer";
import {
  activeOfferStatus,
  type SellerOfferStatus,
  SellerOfferStatusBadge,
} from "@/components/open-orders/seller-offer-status";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSellerOfferStore } from "@/hooks/use-seller-offer-store";
import {
  useOpenOrderHistory,
  useOpenOrderPool,
} from "@/hooks/use-shop-owner-api";
import { shortOrderId } from "@/lib/order-list-filters";
import { customerTotals } from "@/lib/seller-offer";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 30;

type Row = {
  bidId: number;
  orderNumber: string;
  detail: string;
  total: number | null;
  status: SellerOfferStatus;
};

/** Open orders: each opens over the whole screen (client 2027-01-02). */
export default function OpenOrdersPage() {
  const pool = useOpenOrderPool();
  const past = useOpenOrderHistory();
  const show = useSellerOfferStore((state) => state.show);

  const active = (pool.data?.pool ?? []).map<Row>((offer) => ({
    bidId: offer.bidId,
    orderNumber: offer.orderNumber,
    detail: offer.customerArea ?? "—",
    // The seller's own total once it is sent.
    total: offer.finalTotal ?? customerTotals(offer.items).finalTotal,
    status: activeOfferStatus(
      offer,
      Boolean(offer.priceFrozenAt) ||
        (offer.offerDeadline !== null &&
          new Date(offer.offerDeadline).getTime() <= Date.now()),
    ),
  }));
  const history = (past.data?.history ?? []).map<Row>((entry) => ({
    bidId: entry.offerId,
    orderNumber: entry.orderNumber,
    detail: format(new Date(entry.createdAt), "d MMM, h:mm a"),
    total: entry.finalTotal,
    status: entry.outcome,
  }));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <h1 className="text-xl font-bold tracking-tight">Open Orders</h1>
      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">Active ({active.length})</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="active">
          <OfferTable
            rows={active}
            detailLabel="Area"
            empty="No open orders now. A new one opens on your screen by itself."
            query={pool}
            onOpen={(bidId) => show(bidId)}
          />
        </TabsContent>
        <TabsContent value="history">
          <OfferTable
            rows={history}
            detailLabel="Date"
            empty="No past offers yet."
            query={past}
            onOpen={(bidId) => show(bidId, true)}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function OfferTable({
  rows,
  detailLabel,
  empty,
  query,
  onOpen,
}: {
  rows: Row[];
  detailLabel: string;
  empty: string;
  query: { isLoading: boolean; isError: boolean; refetch: () => unknown };
  onOpen: (bidId: number) => void;
}) {
  const isMobile = useIsMobile();
  const [page, setPage] = useState(1);
  const pad = isMobile ? "px-1.5" : undefined;
  const message = (children: React.ReactNode) => (
    <TableRow>
      <TableCell
        colSpan={5}
        className="h-24 whitespace-normal text-center text-muted-foreground"
      >
        {children}
      </TableCell>
    </TableRow>
  );

  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <Table className={isMobile ? "table-fixed text-xs" : undefined}>
        {isMobile ? (
          <colgroup>
            <col className="w-[28%]" />
            <col className="w-[27%]" />
            <col className="w-[19%]" />
            <col className="w-[14%]" />
            <col className="w-[12%]" />
          </colgroup>
        ) : null}
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className={pad}>Order ID</TableHead>
            <TableHead className={pad}>{detailLabel}</TableHead>
            <TableHead className={cn("text-right", pad)}>Amount</TableHead>
            <TableHead className={pad}>Status</TableHead>
            <TableHead className={cn("text-right", pad)}>
              {isMobile ? <span className="sr-only">Action</span> : "Action"}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {query.isLoading
            ? Array.from({ length: 4 }, (_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            : query.isError
              ? message(
                  <>
                    Open orders could not be loaded.{" "}
                    <Button
                      variant="link"
                      className="h-auto p-0"
                      onClick={() => query.refetch()}
                    >
                      Try again
                    </Button>
                  </>,
                )
              : rows.length === 0
                ? message(empty)
                : rows
                    .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
                    .map((row) => (
                      <TableRow
                        key={row.bidId}
                        className="cursor-pointer"
                        onClick={() => onOpen(row.bidId)}
                      >
                        <TableCell
                          className={cn("font-medium tabular-nums", pad)}
                          title={row.orderNumber}
                        >
                          {isMobile
                            ? shortOrderId(row.orderNumber)
                            : row.orderNumber}
                        </TableCell>
                        <TableCell className={cn("truncate", pad)}>
                          {row.detail}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-medium tabular-nums",
                            pad,
                          )}
                        >
                          {row.total === null
                            ? "—"
                            : `${isMobile ? "" : "৳ "}${row.total.toLocaleString("en-IN")}`}
                        </TableCell>
                        <TableCell className={pad}>
                          <SellerOfferStatusBadge
                            status={row.status}
                            iconOnly={isMobile}
                          />
                        </TableCell>
                        <TableCell className={cn("text-right", pad)}>
                          <Button
                            variant="outline"
                            size={isMobile ? "icon" : "sm"}
                            className={isMobile ? "size-7" : undefined}
                            aria-label={`View ${row.orderNumber}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              onOpen(row.bidId);
                            }}
                          >
                            {isMobile ? <Eye className="size-3.5" /> : "View"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
        </TableBody>
      </Table>
      <ListFooter
        page={page}
        total={rows.length}
        noun="open order"
        onPageChange={setPage}
      />
    </section>
  );
}
