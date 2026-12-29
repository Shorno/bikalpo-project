/**
 * The consumer's one-page profile has a Home and a Delivery tab, each holding
 * one saved address (client 2026-12-27). Addresses saved before that carry any
 * label, so they are placed here.
 */
export const PROFILE_ADDRESS_LABELS = {
  home: "Home",
  delivery: "Delivery",
} as const;

export type ProfileAddressSlot = keyof typeof PROFILE_ADDRESS_LABELS;

type SavedAddress = { id: number; label: string; isDefault: boolean };

/** The address behind each tab; any further ones are only offered at checkout. */
export function pickProfileAddresses<T extends SavedAddress>(
  addresses: readonly T[],
): Record<ProfileAddressSlot, T | null> {
  // Newest first, so making another address the default never swaps the tabs.
  const rows = [...addresses].sort((a, b) => b.id - a.id);
  const labelled = (slot: ProfileAddressSlot) =>
    rows.find((row) => row.label.trim().toLowerCase() === slot);
  const home = labelled("home") ?? null;
  const others = rows.filter((row) => row !== home);
  const delivery =
    labelled("delivery") ??
    others.find((row) => row.isDefault) ??
    others[0] ??
    null;
  return { home, delivery };
}
