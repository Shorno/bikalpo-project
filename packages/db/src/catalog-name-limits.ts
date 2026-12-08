/**
 * Character limits for catalog names (client review 2026-12-08). Short
 * names keep product tables readable on a phone: purchase and sales lists
 * show them in fixed-width columns.
 *
 * Names saved before the limits stay as they are; a limit applies when a
 * name is created or renamed.
 */
export const CATALOG_NAME_LIMITS = {
  type: 12,
  category: 12,
  subCategory: 12,
  productName: 25,
} as const;

export type CatalogNameKind = keyof typeof CATALOG_NAME_LIMITS;

const LABELS: Record<CatalogNameKind, string> = {
  type: "Type",
  category: "Category",
  subCategory: "Sub category",
  productName: "Product Name",
};

/** Trims and collapses inner spaces, the way names are saved. */
export function tidyCatalogName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

/**
 * The message for a name over its limit, or null when it fits. Pass the
 * saved name on rename: an unchanged older name is never rejected.
 */
export function catalogNameLengthError(
  kind: CatalogNameKind,
  name: string,
  savedName?: string | null,
) {
  const tidy = tidyCatalogName(name);
  if (savedName != null && tidy === tidyCatalogName(savedName)) return null;
  const limit = CATALOG_NAME_LIMITS[kind];
  return tidy.length > limit
    ? `${LABELS[kind]} can be at most ${limit} characters (${tidy.length} entered)`
    : null;
}
