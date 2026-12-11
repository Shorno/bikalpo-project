/** Subdomains the web app serves a portal on (see apps/web/proxy.ts). */
export const PORTAL_SUBDOMAIN_PREFIXES = [
  "shop",
  "b2b",
  "warehouse",
  "delivery",
  "sales",
] as const;

const PORTAL_PREFIXES = new Set<string>(PORTAL_SUBDOMAIN_PREFIXES);

/**
 * Every origin in the list plus the root site and every portal subdomain of
 * it: `https://bikalpo.com` also allows `https://sales.bikalpo.com`,
 * `https://delivery.bikalpo.com` and the rest, on the same scheme and port.
 *
 * The browser on a portal calls the API directly, so a portal missing from
 * CORS_ORIGINS loads its server-rendered shell but none of its client data:
 * the session never arrives (no sign-out) and every query spins.
 */
export function withPortalOrigins(origins: string[]): string[] {
  const result = new Set<string>();

  for (const raw of origins) {
    const trimmed = raw.trim();
    const origin = /^https?:\/\//i.test(trimmed)
      ? trimmed.replace(/\/+$/, "")
      : trimmed;
    if (!origin) continue;
    result.add(origin);

    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      continue; // e.g. app schemes such as "mybettertapp://"
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;

    const [prefix, ...rest] = url.hostname.split(".");
    const rootHost =
      prefix && rest.length > 0 && PORTAL_PREFIXES.has(prefix)
        ? rest.join(".")
        : url.hostname;

    const port = url.port ? `:${url.port}` : "";
    result.add(`${url.protocol}//${rootHost}${port}`);
    for (const portal of PORTAL_SUBDOMAIN_PREFIXES) {
      result.add(`${url.protocol}//${portal}.${rootHost}${port}`);
    }
  }

  return [...result];
}
