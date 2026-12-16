import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import type { ComponentProps } from "react";
import { DeliveryExecution } from "@/components/features/delivery/delivery-execution";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DELIVERY_PORTAL_BASE } from "@/lib/delivery-routing";
import { client } from "@/utils/orpc";
import { BackLink } from "@/components/navigation/back-link";

export const dynamic = "force-dynamic";

function StatusBadge({ status }: { status: string }) {
  const variants: Record<
    string,
    "default" | "secondary" | "outline" | "destructive"
  > = {
    assigned: "secondary",
    out_for_delivery: "default",
    completed: "outline",
    partial: "destructive",
  };
  const labels: Record<string, string> = {
    assigned: "Assigned",
    out_for_delivery: "Out for Delivery",
    completed: "Completed",
    partial: "Partial",
  };
  return (
    <Badge
      variant={variants[status] || "secondary"}
      className="text-[10px] sm:text-xs"
    >
      {labels[status] || status.replace(/_/g, " ")}
    </Badge>
  );
}

function formatGroupDate(group: {
  status: string;
  assignedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
}) {
  const isHistory = group.status === "completed" || group.status === "partial";
  const date =
    (isHistory && group.completedAt) ||
    group.assignedAt ||
    group.createdAt;
  const label =
    isHistory && group.completedAt ? "Completed" : "Assigned";
  return `${label} ${format(new Date(date), "MMM d, yyyy")}`;
}

function StatCard({
  label,
  value,
  variant = "default",
}: {
  label: string;
  value: number;
  variant?: "default" | "success" | "destructive";
}) {
  const bgClass =
    variant === "success"
      ? "bg-emerald-50"
      : variant === "destructive"
        ? "bg-red-50"
        : "bg-muted/50";
  const valueClass =
    variant === "success"
      ? "text-emerald-600"
      : variant === "destructive"
        ? "text-red-600"
        : "";

  return (
    <div className={`text-center p-2 rounded-lg ${bgClass}`}>
      <p className={`text-lg sm:text-xl font-bold ${valueClass}`}>{value}</p>
      <p className="text-[10px] sm:text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

export default async function DeliveryRunPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let group: ComponentProps<typeof DeliveryExecution>["group"] | null = null;
  try {
    const result = await client.deliveryman.getMyGroupById({ id: Number(id) });
    group = result.group as unknown as ComponentProps<
      typeof DeliveryExecution
    >["group"];
  } catch {
    notFound();
  }

  if (!group) {
    notFound();
  }

  // Calculate stats from invoices
  const invoices = group.invoices || [];
  type DeliveryInvoice = (typeof invoices)[number];
  const pendingInvoices = invoices.filter(
    (inv: DeliveryInvoice) => inv.status === "pending",
  ).length;
  const deliveredInvoices = invoices.filter(
    (inv: DeliveryInvoice) => inv.status === "delivered",
  ).length;
  const failedInvoices = invoices.filter(
    (inv: DeliveryInvoice) => inv.status === "failed",
  ).length;
  const totalValue = invoices.reduce(
    (sum: number, inv: DeliveryInvoice) => sum + Number(inv.invoice.grandTotal),
    0,
  );

  return (
    <div className="flex flex-col gap-3 sm:gap-6">
      {/* Compact Header */}
      <div className="flex items-center gap-2 sm:gap-4">
        <BackLink href={`${DELIVERY_PORTAL_BASE}/deliveries`}>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 sm:h-9 sm:w-9 shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </BackLink>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight truncate">
              {group.groupName}
            </h1>
            <StatusBadge status={group.status} />
          </div>
          <p className="text-[10px] sm:text-sm text-muted-foreground">
            {formatGroupDate(group)}
          </p>
        </div>
      </div>

      {/* Stats Summary - Compact horizontal on mobile */}
      <Card className="p-0">
        <CardContent className="p-3 sm:p-4">
          <div className="grid grid-cols-4 gap-2 sm:gap-4">
            <StatCard label="Pending" value={pendingInvoices} />
            <StatCard
              label="Delivered"
              value={deliveredInvoices}
              variant="success"
            />
            <StatCard
              label="Failed"
              value={failedInvoices}
              variant="destructive"
            />
            <div className="text-center p-2 rounded-lg bg-primary/10">
              <p className="text-lg sm:text-xl font-bold text-primary">
                {invoices.length}
              </p>
              <p className="text-[10px] sm:text-xs text-muted-foreground">
                Total
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-3 border-t text-xs sm:text-sm">
            <span className="text-muted-foreground">Amount to Collect</span>
            <span className="font-semibold">
              ৳{totalValue.toLocaleString()}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Notes - Show only if exists, compact */}
      {group.notes && (
        <Card className="p-0 bg-amber-50/50 border-amber-200">
          <CardContent className="p-3 sm:p-4">
            <p className="text-xs font-medium text-amber-800 mb-1">Notes</p>
            <p className="text-xs sm:text-sm text-amber-900 whitespace-pre-wrap">
              {group.notes}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Invoices List */}
      <DeliveryExecution group={group} />
    </div>
  );
}
