import { getRootOrigin } from "@/lib/portal-urls";

/**
 * The public main site for whatever host we are on (`warehouse.bikalpo.com` →
 * `bikalpo.com`). Deliberately not NEXT_PUBLIC_APP_SUBDOMAIN_URL: production
 * had it set to app.bikalpo.com, a dead host, which broke every store link.
 */
export function getPublicAppBaseUrl(currentOrigin?: string) {
  return getRootOrigin(currentOrigin);
}

export function getWarehouseStorefrontUrl(
  warehouseSlug: string,
  currentOrigin?: string,
) {
  return `${getPublicAppBaseUrl(currentOrigin)}/w/${encodeURIComponent(warehouseSlug)}`;
}
