const SITES = {
  facebook: { host: "facebook.com", short: "fb.com" },
  instagram: { host: "instagram.com", short: "instagr.am" },
} as const;

export type SocialSite = keyof typeof SITES;

/**
 * The full address of a Facebook or Instagram profile, from a link or only the
 * user name; null when it is neither. Anything else must never become a link.
 */
export function socialLink(site: SocialSite, text: string | null | undefined) {
  const { host, short } = SITES[site];
  const value = text?.trim().replace(/^@/, "") ?? "";
  const home = `https://www.${host}`;
  if (/^[\w.]+$/.test(value) && value !== host && value !== short) {
    return `${home}/${value}`;
  }
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  const from = url.hostname.replace(/^(www|m|web|mobile)\./, "");
  const path = url.pathname.replace(/\/+$/, "");
  if ((from !== host && from !== short) || !path) return null;
  // Older Facebook profiles have a number instead of a name.
  const id = path === "/profile.php" ? url.searchParams.get("id") : null;
  return `${home}${path}${id ? `?id=${encodeURIComponent(id)}` : ""}`;
}
