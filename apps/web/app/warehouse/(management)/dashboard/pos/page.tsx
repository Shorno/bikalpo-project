"use client";

import { OwnerPosScreen } from "@/components/features/pos/owner-pos-screen";

// Same POS as the retailer's (client 2026-12-20, item 20).
export default function WarehousePosPage() {
  return <OwnerPosScreen kind="warehouse" />;
}
