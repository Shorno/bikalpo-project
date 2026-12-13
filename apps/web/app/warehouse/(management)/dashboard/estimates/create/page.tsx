"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SalesmanEstimateForm } from "@/components/features/estimates/salesman-estimate-form";
import { Button } from "@/components/ui/button";

/**
 * The wholesaler makes an estimate itself, with no salesman: the same form
 * the sales panel uses, for every connected retailer and wholesaler.
 */
export default function CreateWarehouseEstimatePage() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId");

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <Button asChild variant="ghost" size="icon" className="shrink-0">
          <Link href="/warehouse/dashboard/estimates">
            <ArrowLeft className="h-5 w-5" />
            <span className="sr-only">Back</span>
          </Link>
        </Button>
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            Create Estimate
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick connected customers and products from your stock. A discount
            above 5% waits in Pending until you approve it.
          </p>
        </div>
      </div>

      <SalesmanEstimateForm
        mode="create"
        portal="warehouse"
        basePath="/warehouse/dashboard"
        preselectedCustomerId={customerId}
      />
    </div>
  );
}
