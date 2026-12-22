"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import {
  type DashboardPortal,
  portalBasePath,
} from "@/components/dashboard/daybook/daybook-notifications";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

/** The Low Stock page's own starting limit for a wholesaler. */
const WAREHOUSE_LOW_LIMIT = 10;
const SHOWN = 3;

type AlertLine = { detail: string; key: string; name: string };
type AlertState = {
  isError: boolean;
  isPending: boolean;
  lines: AlertLine[];
};

/** Same lists as the Low Stock and Expired Products pages. */
function useStockAlerts(portal: DashboardPortal): {
  expiry: AlertState;
  low: AlertState;
} {
  const isWarehouse = portal === "warehouse";
  const shopLow = useQuery(
    orpc.shopOwner.getLowStockProducts.queryOptions({ enabled: !isWarehouse }),
  );
  const warehouseLow = useQuery(
    orpc.stockOverview.getLowStockProducts.queryOptions({
      enabled: isWarehouse,
      input: { ownerType: "warehouse", threshold: WAREHOUSE_LOW_LIMIT },
    }),
  );
  const shopExpiry = useQuery(
    orpc.shopOwner.getExpiryStock.queryOptions({ enabled: !isWarehouse }),
  );
  const warehouseExpiry = useQuery(
    orpc.warehouse.getExpiryStock.queryOptions({ enabled: isWarehouse }),
  );
  const low = isWarehouse ? warehouseLow : shopLow;
  const expiry = isWarehouse ? warehouseExpiry : shopExpiry;

  const lowLines: AlertLine[] = isWarehouse
    ? (warehouseLow.data?.items ?? []).map((item) => {
        const left = Math.min(...item.variants.map((row) => row.available));
        return {
          detail: left <= 0 ? "Out of stock" : `${left} left`,
          key: item.key,
          name: item.name,
        };
      })
    : (shopLow.data?.products ?? []).map((item) => {
        const worst = item.variants.toSorted(
          (a, b) => a.availableQty - b.availableQty,
        )[0];
        return {
          detail:
            !worst || worst.availableQty <= 0
              ? "Out of stock"
              : `${worst.stockDisplay} left`,
          key: String(item.productId),
          name: item.productName,
        };
      });

  return {
    expiry: {
      isError: expiry.isError,
      isPending: expiry.isPending,
      lines: (expiry.data?.products ?? []).map((item) => ({
        detail: `${item.status === "expired" ? "Expired" : "Expires"} ${new Intl.DateTimeFormat(
          "en-GB",
          { day: "numeric", month: "short", timeZone: "UTC", year: "2-digit" },
        ).format(new Date(`${item.lastExpiry.slice(0, 10)}T00:00:00Z`))}`,
        key: String(item.productId),
        name: item.name,
      })),
    },
    low: { isError: low.isError, isPending: low.isPending, lines: lowLines },
  };
}

function AlertColumn({
  countClass,
  empty,
  href,
  label,
  state,
}: {
  /** Colour of the count when there is something to look at. */
  countClass: string;
  empty: string;
  href: string;
  label: string;
  state: AlertState;
}) {
  return (
    <div className="min-w-0 px-4 py-4">
      <Link className="group block" href={href}>
        <span
          className={cn(
            "block font-semibold text-3xl tabular-nums leading-none",
            state.lines.length > 0 ? countClass : "text-muted-foreground",
          )}
        >
          {state.isPending || state.isError ? "–" : state.lines.length}
        </span>
        <span className="mt-1.5 flex items-center gap-1 font-medium text-sm group-hover:underline">
          {label}
          <ChevronRightIcon className="size-4 text-muted-foreground" />
        </span>
      </Link>
      {state.lines.length > 0 ? (
        <ul className="mt-3 space-y-2 border-t pt-3 text-sm">
          {state.lines.slice(0, SHOWN).map((line) => (
            <li key={line.key}>
              <span className="block truncate" title={line.name}>
                {line.name}
              </span>
              <span className="text-muted-foreground text-xs">
                {line.detail}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-muted-foreground text-sm">
          {state.isPending
            ? "Loading…"
            : state.isError
              ? "Could not load."
              : empty}
        </p>
      )}
    </div>
  );
}

export function DaybookStockAlert({ portal }: { portal: DashboardPortal }) {
  const base = portalBasePath(portal);
  const { expiry, low } = useStockAlerts(portal);
  return (
    <div className="grid grid-cols-2 divide-x">
      <AlertColumn
        countClass="text-amber-700"
        empty="No product is low."
        href={`${base}/stock/low`}
        label="Low"
        state={low}
      />
      <AlertColumn
        countClass="text-destructive"
        empty="Nothing expires soon."
        href={`${base}/stock/expired`}
        label="Expiry"
        state={expiry}
      />
    </div>
  );
}
