import { getPortalUrl } from "@/lib/portal-urls";

export const DELIVERY_PORTAL_BASE = "/dashboard";

export function getDeliverySubdomainUrl(currentOrigin?: string) {
  return getPortalUrl("delivery", currentOrigin);
}
