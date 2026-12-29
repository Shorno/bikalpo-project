"use client";

import {
  IconBrandAndroid,
  IconBrandApple,
  IconBrandFacebook,
  IconBrandInstagram,
} from "@tabler/icons-react";
import { Globe2, Mail, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { getPublicAppBaseUrl } from "@/lib/customer-storefront-preview";
import { platformSocialLinks } from "@/lib/platform-social-links";
import { getPortalHomeUrl } from "@/lib/portal-redirect";
import { cn } from "@/lib/utils";
import styles from "./landing-footer.module.css";

const contactDetails = [
  { Icon: Phone, text: "+880 1XXX-XXXXXX" },
  { Icon: Mail, text: "support@bikalpo.com" },
  { Icon: Globe2, text: "www.bikalpo.com" },
];
const apps = [
  { label: "Android", Icon: IconBrandAndroid },
  { label: "Apple", Icon: IconBrandApple },
];
const siteLinks = [
  { label: "Home", href: "/" },
  { label: "All Stores", href: "/stores" },
  { label: "Help Centre", href: "/help-center" },
  { label: "Contact Us", href: "/contact" },
];
const legalLinks = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
];
const linkStyle =
  "inline-flex min-h-9 items-center text-[var(--footer-ink)] hover:text-[var(--footer-brand)] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--footer-brand)]";

/**
 * The buyer pages' footer: the three blocks of the client's drawing
 * (2026-12-27), never taller than one phone screen.
 */
export function LandingFooter() {
  const { mainSite, supportLinks } = useFooterLinks();

  return (
    <footer className={styles.footer}>
      <div className="site-container px-4 py-4 text-sm sm:py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="grid gap-x-12 gap-y-4 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Link
              href={`${mainSite}/`}
              aria-label="Bikalpo home"
              className="inline-flex items-center gap-2 text-xl font-bold tracking-tight text-[var(--footer-brand)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--footer-brand)]"
            >
              <Image
                src="/logos/bikalpo-logo.jpg"
                alt=""
                width={1080}
                height={1316}
                sizes="40px"
                className="size-10 rounded-md object-cover"
              />
              Bikalpo
            </Link>
            <nav aria-label="Support" className="mt-1">
              <ul className="grid grid-cols-2 gap-x-4">
                {supportLinks.map(({ label, href }) => (
                  <li key={label}>
                    {href.startsWith("/login") ? (
                      // A full page load: the pop-up sign-in that a Link opens
                      // would not go on to the chosen page.
                      <a href={href} className={linkStyle}>
                        {label}
                      </a>
                    ) : (
                      <Link href={href} className={linkStyle}>
                        {label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 border-t border-[var(--footer-line)] pt-4 md:block md:border-0 md:pt-0">
            <address className="space-y-2 not-italic">
              {contactDetails.map(({ Icon, text }) => (
                <p key={text} className="flex items-center gap-2.5">
                  <Icon
                    className="size-4 shrink-0 text-[var(--footer-brand)]"
                    aria-hidden="true"
                  />
                  <span className="break-all">{text}</span>
                </p>
              ))}
            </address>
            <div className="flex gap-2 md:mt-4">
              {platformSocialLinks.map(({ label, url }) => {
                const Icon =
                  label === "Facebook" ? IconBrandFacebook : IconBrandInstagram;
                const box =
                  "inline-flex size-11 items-center justify-center rounded-md border border-[var(--footer-line)] bg-white/40 text-[var(--footer-brand)]";
                return url ? (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Bikalpo on ${label} (opens in a new tab)`}
                    className={cn(box, "hover:bg-white")}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </a>
                ) : (
                  <span
                    key={label}
                    role="img"
                    aria-label={`${label}, coming soon`}
                    title={`${label}, coming soon`}
                    className={box}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 md:flex md:flex-col md:items-start">
            {apps.map(({ label, Icon }) => (
              <span
                key={label}
                className="flex items-center gap-2.5 rounded-md border border-[var(--footer-line)] bg-white/40 px-2.5 py-1.5 md:min-w-40"
              >
                <Icon className="size-6 shrink-0" aria-hidden="true" />
                <span className="leading-tight">
                  {label}
                  <span className="block text-xs text-[var(--footer-muted)]">
                    Coming soon
                  </span>
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="mt-4 border-t border-[var(--footer-line)] pt-2 lg:mt-6 lg:flex lg:items-center lg:justify-between lg:pt-4">
          <nav aria-label="Site">
            <ul className="flex flex-wrap justify-between gap-x-2 lg:justify-start lg:gap-x-6">
              {siteLinks.map(({ label, href }) => (
                <li key={href}>
                  <Link href={`${mainSite}${href}`} className={linkStyle}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex flex-wrap items-center justify-between gap-x-6 text-xs text-[var(--footer-muted)]">
            <p>© {new Date().getFullYear()} Bikalpo. All rights reserved.</p>
            <ul className="flex gap-4">
              {legalLinks.map(({ label, href }) => (
                <li key={href}>
                  <Link href={`${mainSite}${href}`} className={linkStyle}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}

/**
 * The retailer's own site shows this footer too. It has the account pages but
 * not the public ones, so those links go to the main site there.
 */
function useFooterLinks() {
  const { data: session, isPending } = authClient.useSession();
  // Known in the browser only, so the first render matches the server's.
  const [browser, setBrowser] = useState({ ready: false, mainSite: "" });
  useEffect(() => {
    const main = getPublicAppBaseUrl(window.location.origin);
    setBrowser({
      ready: true,
      mainSite: main === window.location.origin ? "" : main,
    });
  }, []);

  const { ready, mainSite } = browser;
  const user = ready ? session?.user : undefined;
  const businessHome = user ? getPortalHomeUrl(user.role) : null;
  // A signed-out buyer signs in first, then lands on the page they chose.
  const signedOut = ready && !isPending && !user;
  const account = (path: string) =>
    signedOut ? `/login?redirect=${encodeURIComponent(path)}` : path;

  return {
    mainSite,
    supportLinks: [
      { label: "Our Ecosystem", href: `${mainSite}/ecosystem` },
      {
        label: "Manage property",
        href: `${mainSite}${account("/account/to-let")}`,
      },
      {
        label: "Manage business",
        href: businessHome ?? `${mainSite}/b2b/register`,
      },
      { label: "About Store", href: `${mainSite}/about` },
      { label: "Report", href: account("/account/support") },
      { label: "My order", href: account("/account/orders") },
    ],
  };
}
