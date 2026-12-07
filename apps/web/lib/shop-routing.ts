import { getPortalUrl } from "@/lib/portal-urls";

export function getShopSubdomainUrl(currentOrigin?: string) {
  return getPortalUrl("shop", currentOrigin);
}
