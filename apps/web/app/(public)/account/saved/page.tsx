import { Suspense } from "react";
import { SavedItemsClient } from "@/components/account/saved-items-client";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = {
  title: "Saved Items",
};

export default function SavedItemsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-36 w-full" />
        </div>
      }
    >
      <SavedItemsClient />
    </Suspense>
  );
}
