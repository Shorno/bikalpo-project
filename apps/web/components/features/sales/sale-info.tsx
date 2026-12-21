"use client";

import type React from "react";
import { Panel } from "@/components/features/purchases/purchase-order-detail-view";
import { cn } from "@/lib/utils";

/**
 * The Info block of a Sales View, as the client laid it out (2026-12-21):
 * ID, Date, Ref and Status on the left; Customer, Mobile, Location and
 * Payment on the right. On a phone the fields run in the client's order.
 */
export type SaleInfoData = {
  id: string;
  customer: string;
  customerCode?: string | null;
  mobile?: string | null;
  date?: string | Date | null;
  reference?: string | null;
  location?: string | null;
  payment?: string | null;
  status: string;
};

/** "11:30 PM, 25-Jul-2026". */
export function saleInfoDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const time = date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const day = String(date.getDate()).padStart(2, "0");
  const month = date.toLocaleString("en-US", { month: "short" });
  return `${time}, ${day}-${month}-${date.getFullYear()}`;
}

function Row({
  label,
  side,
  mono,
  children,
}: {
  label: string;
  side: "left" | "right";
  mono?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2",
        side === "left" ? "sm:col-start-1" : "sm:col-start-2",
      )}
    >
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 font-medium", mono && "tabular-nums")}>
        {children}
      </dd>
    </div>
  );
}

export function SaleInfo({ data }: { data: SaleInfoData }) {
  return (
    <Panel title="Info">
      {/* Fields in the client's order; dense flow puts each in its column. */}
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-flow-row-dense sm:grid-cols-2">
        <Row label="ID" side="left" mono>
          {data.id}
        </Row>
        <Row label="Customer" side="right">
          {data.customer}
          {data.customerCode ? (
            <span className="font-normal text-muted-foreground">
              {" "}
              ({data.customerCode})
            </span>
          ) : null}
        </Row>
        <Row label="Mobile" side="right" mono>
          {data.mobile || "—"}
        </Row>
        <Row label="Date" side="left">
          {saleInfoDate(data.date)}
        </Row>
        <Row label="Ref" side="left" mono>
          {data.reference || "—"}
        </Row>
        <Row label="Location" side="right">
          {data.location || "—"}
        </Row>
        <Row label="Payment" side="right">
          {data.payment || "—"}
        </Row>
        <Row label="Status" side="left">
          {data.status}
        </Row>
      </dl>
    </Panel>
  );
}
