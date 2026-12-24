import { env } from "@bikalpo-project/env/web";

/**
 * Where to reach the API. On the server the web and API containers share a
 * Docker network, so INTERNAL_API_URL (for example http://bikalpo-api:3000)
 * skips the domain, HTTPS and the proxy. A browser cannot reach that address,
 * so there, and wherever it is not set, the public address is used.
 */
export function getApiBaseUrl(): string {
  const internal =
    typeof window === "undefined" ? process.env.INTERNAL_API_URL : undefined;
  return (internal || env.NEXT_PUBLIC_SERVER_URL).replace(/\/+$/, "");
}
