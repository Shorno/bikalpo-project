"use client";

import { format } from "date-fns";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import {
  consumerLineDetails,
  getConsumerOrderPresentation,
  mainOrderLine,
} from "@/lib/consumer-order-presentation";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/utils/currency";
import type { ConsumerOrder } from "./order-tabs";
import { ReorderButton } from "./reorder-button";

/** One order in My Orders. The whole row opens the order. */
export function OrderCard({ order }: { order: ConsumerOrder }) {
  const presentation = getConsumerOrderPresentation(order, order.journey);
  const main = mainOrderLine(order.items);
  const others = order.items.length - 1;

  return (
    <li className="relative flex gap-3 p-4 transition-colors hover:bg-muted/40 sm:gap-4">
      <div className="relative size-14 shrink-0 overflow-hidden rounded-md border bg-muted sm:size-16">
        <Image
          src={main?.productImage || "/placeholder-image.svg"}
          alt=""
          fill
          sizes="64px"
          className="object-cover"
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 truncate text-sm font-medium sm:text-base">
            <Link
              href={`/account/orders/${order.orderNumber}`}
              className="outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
            >
              {main?.productName ?? order.orderNumber}
            </Link>
          </h2>
          <p className="shrink-0 text-sm font-semibold tabular-nums sm:text-base">
            {formatPrice(order.total)}
          </p>
        </div>

        {main ? (
          <p className="mt-0.5 truncate text-xs text-muted-foreground sm:text-sm">
            {consumerLineDetails(main)} × {main.modifiedQty ?? main.quantity}
            {others > 0 ? `, +${others} more` : null}
          </p>
        ) : null}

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
            {order.journey.phase === "delivered" ? (
              <ReorderButton
                shopId={order.shopId}
                items={order.items}
                className="relative z-10 h-7 px-2.5 text-xs"
              />
            ) : null}
            <Badge
              variant="outline"
              className={cn("rounded-md", presentation.badgeClassName)}
            >
              {presentation.label}
            </Badge>
          </div>
        </div>
      </div>
    </li>
  );
}
