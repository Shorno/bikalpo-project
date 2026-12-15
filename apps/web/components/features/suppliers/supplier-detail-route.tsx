"use client";

import { ManualSupplierDetail } from "./manual-supplier-detail";
import { SupplierDetailView } from "./supplier-detail-view";
import type { SupplierPortal } from "./supplier-portal";

/**
 * One detail address for both kinds of supplier (client 2026-12-14): a manual
 * supplier's id is a number, a platform wholesaler's is its user id.
 */
export function SupplierDetailRoute({
  portal,
  id,
  listHref,
}: {
  portal: SupplierPortal;
  id: string;
  listHref: string;
}) {
  const key = decodeURIComponent(id);
  if (/^\d+$/.test(key)) {
    return <ManualSupplierDetail portal={portal} id={key} listHref={listHref} />;
  }
  return (
    <SupplierDetailView
      portal={portal}
      kind="connected"
      id={key}
      backHref={listHref}
    />
  );
}
