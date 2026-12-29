import { findBrandInName } from "@bikalpo-project/db/brand-in-name";

/**
 * A brand product's name: the brand, then the display name. A display name
 * that already starts with the brand ("Bengal LPG Cylinder" for Bengal)
 * is kept as it is, so the brand is not written twice. When the name starts
 * or ends with the same brand written another way ("Bashundara LPG
 * Cylinder" for Bashundhara), the saved spelling takes its place.
 */
export function brandProductName(
  brandName: string | null | undefined,
  displayName: string,
  maxLength = 150,
) {
  const brand = (brandName ?? "").trim();
  const name = displayName.trim();
  if (!brand) return name.slice(0, maxLength);
  const startsWithBrand =
    name.toLowerCase().startsWith(brand.toLowerCase()) &&
    (name.length === brand.length || /\s/.test(name[brand.length] ?? ""));
  if (startsWithBrand) return name.slice(0, maxLength);
  const found = findBrandInName(name, [brand]);
  const rest = found && (found.atStart || found.atEnd) ? found.rest : name;
  return `${brand} ${rest}`.trim().slice(0, maxLength);
}
