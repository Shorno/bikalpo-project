import {
  brandInNameMessage,
  findBrandInName,
} from "@bikalpo-project/db/brand-in-name";
import {
  type CatalogNameKind,
  catalogNameLengthError,
} from "@bikalpo-project/db/catalog-name-limits";
import { ORPCError } from "@orpc/server";

/**
 * Rejects a new or renamed catalog name over its limit (client 2026-12-08).
 * Pass the saved name on update so an older, longer name still saves when
 * it is left unchanged.
 */
export function assertCatalogNameLength(
  kind: CatalogNameKind,
  name: string,
  savedName?: string | null,
) {
  const message = catalogNameLengthError(kind, name, savedName);
  if (message) throw new ORPCError("BAD_REQUEST", { message });
}

/**
 * Asks to take a brand out of a new product name: the brand is picked on its
 * own and the system puts it in front (user 2026-12-29). `confirmed` is the
 * person's "Keep" for a brand that is also an ordinary word ("Fresh Milk").
 */
export function assertNoBrandInName(
  name: string,
  brandNames: readonly string[],
  confirmed: boolean | undefined,
) {
  if (confirmed) return;
  const found = findBrandInName(name, brandNames);
  if (found) {
    throw new ORPCError("BAD_REQUEST", { message: brandInNameMessage(found) });
  }
}
