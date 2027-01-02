"use client";

import { Eye } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  isCustomerStorefrontPreview,
  withCustomerStorefrontPreview,
} from "@/lib/customer-storefront-preview";
import { cn } from "@/lib/utils";
import { BuyerNotificationBell } from "./buyer-notification-bell";
import { CartButton } from "./cart-button";
import styles from "./public-header.module.css";
import { publicNavigationLinks } from "./public-navigation";
import { SiteMenu } from "./site-menu";
import { UserDropdown } from "./user-dropdown";

/**
 * The header of every buyer page, a seller's store included (client
 * 2026-12-27). It has no search: each page that needs one has its own.
 */
export function PublicHeader() {
  const searchParams = useSearchParams();
  const previewMode = isCustomerStorefrontPreview(searchParams.get("preview"));

  return (
    <header className={`${styles.header} sticky top-0 z-50`}>
      <div className="site-container px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center gap-2 sm:gap-5">
          <div className={styles.actions}>
            <SiteMenu previewMode={previewMode} />
          </div>

          <Link
            href="/"
            aria-label="Bikalpo home"
            className="flex shrink-0 items-center gap-2 text-xl font-bold tracking-tight text-[var(--header-brand)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--header-brand)]"
          >
            <Image
              src="/logos/bikalpo-logo.jpg"
              alt=""
              width={1080}
              height={1316}
              sizes="40px"
              priority
              className="size-10 rounded-md object-cover"
            />
            <span className="hidden min-[360px]:inline">Bikalpo</span>
          </Link>

          <PageLinks
            previewMode={previewMode}
            className="hidden flex-1 md:grid md:grid-cols-3"
          />

          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <div
              className={`${styles.actions} flex items-center gap-2 sm:gap-3 [&_.absolute]:bg-[var(--header-brand)] [&_.absolute]:text-white`}
            >
              {previewMode ? (
                <span className="inline-flex h-10 items-center gap-1.5 px-3 text-xs font-semibold text-[var(--header-brand)]">
                  <Eye className="size-4" />
                  Preview
                </span>
              ) : (
                <>
                  <BuyerNotificationBell />
                  {/* On a phone the cart floats once it holds a product. */}
                  <div className="max-md:hidden">
                    <CartButton />
                  </div>
                </>
              )}
            </div>
            <div
              // On a phone the bar at the bottom has the profile.
              className={`${styles.actions} max-md:in-data-phone-bar:hidden [&_a]:bg-white [&_a]:font-semibold [&_button]:bg-white [&_button]:font-semibold`}
            >
              <UserDropdown />
            </div>
          </div>
        </div>
      </div>

      <PageLinks
        previewMode={previewMode}
        className="grid grid-cols-3 border-t border-[var(--header-line)] px-4 md:hidden"
      />
    </header>
  );
}

/** Products, Sellers and To-Let. */
function PageLinks({
  previewMode,
  className,
}: {
  previewMode: boolean;
  className: string;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className={className}>
      {publicNavigationLinks.map(({ label, href }) => {
        const isActive = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={withCustomerStorefrontPreview(
              href,
              previewMode && href === "/products",
            )}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "inline-flex h-11 items-center justify-center px-4 text-base focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[var(--header-brand)]",
              isActive
                ? "font-bold text-[var(--header-brand)]"
                : "font-semibold text-[var(--header-ink)] transition-colors hover:text-[var(--header-brand)]",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
