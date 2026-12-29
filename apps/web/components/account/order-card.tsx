"use client";

import { format } from "date-fns";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import {
  getConsumerOrderPresentation,
  mainOrderLine,
  orderProductCount,
} from "@/lib/consumer-order-presentation";
import type { PastOrderItem } from "@/lib/consumer-cart";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/utils/currency";
import type { ConsumerOrder } from "./order-tabs";
import { ReorderButton } from "./reorder-button";

/** One order in My Orders. */
export function OrderCard({ order }: { order: ConsumerOrder }) {
  return (
    <OrderRow
      order={order}
      href={`/account/orders/${order.orderNumber}`}
      total={formatPrice(order.total)}
      status={getConsumerOrderPresentation(order, order.journey)}
      canReorder={order.journey.phase === "delivered"}
    />
  );
}

type RowItem = PastOrderItem & Parameters<typeof mainOrderLine>[0][number];

/** A buyer's order in a list, normal or open. The whole row opens it. */
export function OrderRow({
  order,
  href,
  total,
  status,
  canReorder,
}: {
  order: {
    orderNumber: string;
    createdAt: Date | string;
    shopId: string | null;
    items: (RowItem & { productImage: string | null })[];
  };
  href: string;
  total: string;
  status: { label: string; badgeClassName: string };
  canReorder: boolean;
}) {
  const main = mainOrderLine(order.items);
  const productCount = orderProductCount(order.items);

  return (
    <li className="relative flex gap-3 p-4 transition-colors hover:bg-muted/40 sm:gap-4">
      <div className="relative size-14 shrink-0 sm:size-16">
        <Image
          src={main?.productImage || "/placeholder-image.svg"}
          alt=""
          fill
          sizes="64px"
          className="rounded-md border bg-muted object-cover"
        />
        {productCount > 1 ? (
          <Badge className="absolute -top-1.5 -right-1.5 h-5 min-w-5 px-1 tabular-nums">
            {productCount}
            <span className="sr-only"> products</span>
          </Badge>
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 truncate text-sm font-medium sm:text-base">
            <Link
              href={href}
              className="outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
            >
              {main?.productName ?? order.orderNumber}
            </Link>
          </h2>
          <p className="shrink-0 text-sm font-semibold tabular-nums sm:text-base">
            {total}
          </p>
        </div>

        <div className="mt-2 flex items-end justify-between gap-3">
          <p className="min-w-0 text-xs text-muted-foreground tabular-nums">
            {/* A phone shows the number without "ORD-", like the shop's lists. */}
            <span className="block whitespace-nowrap sm:inline">
              <span className="max-sm:hidden">ORD-</span>
              {order.orderNumber.replace(/^ORD-/, "")}
            </span>
            <span className="hidden sm:inline"> · </span>
            <span className="block sm:inline">
              {format(new Date(order.createdAt), "d MMM yyyy")}
            </span>
          </p>
          <div className="flex shrink-0 items-center gap-2">
            {canReorder ? (
              <ReorderButton
                shopId={order.shopId}
                items={order.items}
                className="relative z-10 h-7 px-2.5 text-xs"
              />
            ) : null}
            <Badge
              variant="outline"
              className={cn("rounded-md", status.badgeClassName)}
            >
              {status.label}
            </Badge>
          </div>
        </div>
      </div>
    </li>
  );
}
