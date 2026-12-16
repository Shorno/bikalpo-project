"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { useParams } from "next/navigation";
import { WarehouseEstimateEntry } from "@/components/features/estimates/warehouse-estimate-entry";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { orpc } from "@/utils/orpc";
import { BackLink } from "@/components/navigation/back-link";

const BACK = "/warehouse/dashboard/estimates";

/**
 * Edit an estimate the wholesaler made itself (no salesman), on the same
 * screen as Create (client 2026-12-14).
 */
export default function EditWarehouseEstimatePage() {
  const params = useParams();
  const estimateId = Number(params.id);

  const { data, isLoading, error } = useQuery({
    ...orpc.warehouseEstimate.getEstimateDetail.queryOptions({
      input: { id: estimateId },
    }),
    enabled: Number.isFinite(estimateId),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const estimate = data?.estimate;
  const isOwn =
    !!estimate &&
    estimate.canManage &&
    estimate.direction === "sent" &&
    !estimate.salesmanId;

  if (error || !estimate || !isOwn) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" className="gap-2">
          <BackLink href={BACK}>
            <ArrowLeft className="h-4 w-4" />
            Back to Estimates
          </BackLink>
        </Button>
        <div className="rounded-lg border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
          {estimate && !isOwn
            ? "Only estimates you made yourself can be edited here. Your salesmen edit theirs in the sales panel."
            : "Estimate not found or you do not have access."}
        </div>
      </div>
    );
  }

  const isClosed =
    estimate.status === "converted" || estimate.status === "rejected";
  const hasLegacyItems = estimate.items.some((item) => item.variantId == null);

  if (isClosed || hasLegacyItems) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" className="gap-2">
          <BackLink href={`${BACK}/${estimate.id}`}>
            <ArrowLeft className="h-4 w-4" />
            Back to {estimate.estimateNumber}
          </BackLink>
        </Button>
        <Alert className="border-amber-200 bg-amber-50 text-amber-900">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>
            {hasLegacyItems ? "Legacy estimate" : "Read-only estimate"}
          </AlertTitle>
          <AlertDescription>
            {hasLegacyItems
              ? "This older estimate has products without stock variant snapshots. Create a new estimate instead."
              : "Estimates that became orders or were rejected can't be edited."}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return <WarehouseEstimateEntry estimate={estimate} />;
}
