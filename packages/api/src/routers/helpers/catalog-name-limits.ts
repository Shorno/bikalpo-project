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
