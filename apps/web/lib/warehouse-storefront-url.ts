import { getRootOrigin } from "@/lib/portal-urls";

export function getPublicAppBaseUrl(currentOrigin?: string) {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_SUBDOMAIN_URL;
  if (configuredUrl) return configuredUrl.replace(/\/$/, "");

  return getRootOrigin(currentOrigin);
}

export function getWarehouseStorefrontUrl(
  warehouseSlug: string,
  currentOrigin?: string,
) {
  return `${getPublicAppBaseUrl(currentOrigin)}/w/${encodeURIComponent(warehouseSlug)}`;
}
