import { getPortalUrl } from "@/lib/portal-urls";

export const SALES_PORTAL_BASE = "/dashboard";

export function getSalesSubdomainUrl(currentOrigin?: string) {
  return getPortalUrl("sales", currentOrigin);
}
