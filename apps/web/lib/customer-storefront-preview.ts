import { getPortalUrl, getRootOrigin } from "@/lib/portal-urls";

const CUSTOMER_PREVIEW_VALUE = "customer";

export function isCustomerStorefrontPreview(value: string | null | undefined) {
  return value === CUSTOMER_PREVIEW_VALUE;
}

export function withCustomerStorefrontPreview(
  href: string,
  previewMode: boolean,
) {
  if (!previewMode) return href;

  const [pathAndQuery, hash] = href.split("#", 2);
  const separator = pathAndQuery.includes("?") ? "&" : "?";
  const previewHref = `${pathAndQuery}${separator}preview=${CUSTOMER_PREVIEW_VALUE}`;

  return hash ? `${previewHref}#${hash}` : previewHref;
}

export function getPublicAppBaseUrl(currentOrigin?: string) {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_SUBDOMAIN_URL?.trim();
  if (configuredUrl) return configuredUrl.replace(/\/+$/, "");

  return getRootOrigin(currentOrigin);
}

export function getShopStorefrontUrl(
  shopSlug: string,
  options: { currentOrigin?: string; previewMode?: boolean } = {},
) {
  const url = new URL(
    `/stores/${encodeURIComponent(shopSlug)}`,
    getPublicAppBaseUrl(options.currentOrigin),
  );

  if (options.previewMode) {
    url.searchParams.set("preview", CUSTOMER_PREVIEW_VALUE);
  }

  return url.toString();
}

export function getShopStoreDashboardUrl() {
  return `${getPortalUrl("shop")}/dashboard/stores`;
}

export function getWarehouseStoreDashboardUrl() {
  return `${getPortalUrl("warehouse")}/dashboard/store`;
}
