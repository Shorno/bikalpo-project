/**
 * Number cards on a list page step aside on a phone while the search has text,
 * so the results are in view (client 2026-12-21). They always show on desktop.
 */
export function hideOnPhoneWhileSearching(search: string) {
  return search.trim() ? "max-md:hidden" : "";
}
