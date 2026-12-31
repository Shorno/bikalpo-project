import { createHash } from "node:crypto";

/** The consumer's ID, on the admin pages and on their own dashboard. */
export function consumerNumber(id: string) {
  return `CON-${createHash("md5").update(id).digest("hex").slice(0, 12).toUpperCase()}`;
}
