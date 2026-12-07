export type Portal = "shop" | "b2b" | "warehouse" | "delivery" | "sales";

const PORTAL_PREFIXES = new Set<string>([
  "shop",
  "b2b",
  "warehouse",
  "delivery",
  "sales",
]);

/** Last resort when there is no request or window to read the host from. */
const DEV_ROOT_ORIGIN = "http://bikalpo.localhost:3001";

// Each read must be a literal `process.env.NEXT_PUBLIC_*` so Next.js inlines it.
function configuredPortalUrl(portal: Portal) {
  switch (portal) {
    case "shop":
      return process.env.NEXT_PUBLIC_SHOP_SUBDOMAIN_URL;
    case "b2b":
      return process.env.NEXT_PUBLIC_B2B_SUBDOMAIN_URL;
    case "warehouse":
      return process.env.NEXT_PUBLIC_WAREHOUSE_SUBDOMAIN_URL;
    case "delivery":
      return process.env.NEXT_PUBLIC_DELIVERY_SUBDOMAIN_URL;
    case "sales":
      return process.env.NEXT_PUBLIC_SALES_SUBDOMAIN_URL;
  }
}

function currentOriginOrUndefined(currentOrigin?: string) {
  if (currentOrigin) return currentOrigin;
  if (typeof window !== "undefined") return window.location.origin;
  return undefined;
}

/**
 * The main-site origin for whatever host we are on: `https://shop.bikalpo.com`
 * → `https://bikalpo.com`, `http://sales.bikalpo.localhost:3001` →
 * `http://bikalpo.localhost:3001`.
 */
export function getRootOrigin(currentOrigin?: string) {
  const origin = currentOriginOrUndefined(currentOrigin);
  if (!origin) return DEV_ROOT_ORIGIN;

  try {
    const url = new URL(origin);
    const [prefix, ...rest] = url.hostname.split(".");
    if (prefix && rest.length > 0 && PORTAL_PREFIXES.has(prefix)) {
      url.hostname = rest.join(".");
    }
    return url.origin;
  } catch {
    return DEV_ROOT_ORIGIN;
  }
}

/** The public origin of a server request, from its (forwarded) host headers. */
export function getRequestOrigin(requestHeaders: {
  get(name: string): string | null;
}) {
  const host =
    requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    requestHeaders.get("host");
  if (!host) return undefined;

  const forwardedProto = requestHeaders
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const isLocal = /(^|\.)localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/.test(host);
  const protocol = forwardedProto || (isLocal ? "http" : "https");
  return `${protocol}://${host}`;
}

/**
 * The origin of a portal subdomain, without a trailing slash.
 *
 * Uses NEXT_PUBLIC_<PORTAL>_SUBDOMAIN_URL when it is set. Otherwise it puts
 * the portal prefix on the current root host, so a deploy that forgot the
 * setting still stays on its own domain instead of sending people to
 * localhost.
 */
export function getPortalUrl(portal: Portal, currentOrigin?: string) {
  const configured = configuredPortalUrl(portal)?.trim();
  if (configured) return configured.replace(/\/+$/, "");

  const url = new URL(getRootOrigin(currentOrigin));
  url.hostname = `${portal}.${url.hostname}`;
  return url.origin;
}
