import { isShopPortalRole } from "@bikalpo-project/auth/shop-staff-access";
import { getDeliverySubdomainUrl } from "@/lib/delivery-routing";
import { getPortalUrl } from "@/lib/portal-urls";
import { ADMIN_BASE } from "@/lib/routes";
import { getSalesSubdomainUrl } from "@/lib/sales-routing";
import { getShopSubdomainUrl } from "@/lib/shop-routing";

export function getWarehouseSubdomainUrl(currentOrigin?: string) {
  return getPortalUrl("warehouse", currentOrigin);
}

/**
 * Where a signed-in account lands. Portal URLs come from the
 * NEXT_PUBLIC_*_SUBDOMAIN_URL settings, or from the current domain when one
 * is not set (see getPortalUrl).
 *
 * - Warehouse riders (deliveryman with a warehouse) → delivery subdomain.
 * - Platform riders (deliveryman without a warehouse) → /deliveryman/dashboard
 *   on the main site.
 * - Customers → null (stay where they are).
 */
export function getPortalHomeUrl(
  role: string | null | undefined,
  warehouseId?: string | null,
): string | null {
  if (!role || role === "customer" || role === "consumer") return null;
  if (isShopPortalRole(role)) return `${getShopSubdomainUrl()}/dashboard`;
  if (role === "warehouse") return `${getWarehouseSubdomainUrl()}/dashboard`;
  if (role === "salesman") return `${getSalesSubdomainUrl()}/dashboard`;
  if (role === "deliveryman") {
    return warehouseId
      ? `${getDeliverySubdomainUrl()}/dashboard`
      : "/deliveryman/dashboard";
  }
  if (role === "admin") return ADMIN_BASE;
  return null;
}
