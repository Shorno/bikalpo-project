"use client";

import { Home, Plus, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { HomeProductSearch } from "@/components/features/landing/home-product-search";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useCategoriesWithProducts } from "@/hooks/use-customer-api";
import { authClient } from "@/lib/auth-client";
import { isCustomerStorefrontPreview } from "@/lib/customer-storefront-preview";
import { getPortalHomeUrl } from "@/lib/portal-redirect";
import { cn } from "@/lib/utils";
import { BuyerFloatingButtons } from "./buyer-floating-buttons";

const itemStyle =
  "flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-primary";

/**
 * Puts Home, + and Profile at the bottom of a phone (client's landing page
 * drawing). `--phone-bar` is the bar's height, for the action rows of forms
 * that stick above it. The header leaves its profile button out while the bar
 * shows. Checkout has its own order button there, so no bar.
 */
export function BuyerPhoneBarFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const previewMode = isCustomerStorefrontPreview(
    useSearchParams().get("preview"),
  );
  const isCheckout = pathname.startsWith("/checkout");
  const hasBar = !previewMode && !isCheckout;

  return (
    <div
      data-phone-bar={hasBar || undefined}
      className={cn(hasBar && "max-md:[--phone-bar:3.5rem]")}
    >
      {children}
      {!previewMode && <BuyerFloatingButtons cart={!isCheckout} />}
      {hasBar && <BuyerPhoneBar pathname={pathname} />}
    </div>
  );
}

function BuyerPhoneBar({ pathname }: { pathname: string }) {
  const isHome = pathname === "/";
  const isAccount = pathname.startsWith("/account");
  const profile = useProfileLink();
  const profileContent = (
    <>
      <UserRound className="size-5" aria-hidden="true" />
      Profile
    </>
  );
  const profileStyle = cn(
    itemStyle,
    isAccount ? "text-primary" : "text-muted-foreground",
  );

  return (
    <nav
      aria-label="Phone navigation"
      className="sticky bottom-0 z-40 flex border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
    >
      <Link
        href="/"
        aria-current={isHome ? "page" : undefined}
        className={cn(
          itemStyle,
          isHome ? "text-primary" : "text-muted-foreground",
        )}
      >
        <Home className="size-5" aria-hidden="true" />
        Home
      </Link>
      <SearchSheet />
      {profile.isPage ? (
        <Link
          href={profile.href}
          aria-current={isAccount ? "page" : undefined}
          className={profileStyle}
        >
          {profileContent}
        </Link>
      ) : (
        // Another site, or the sign-in page: that needs a full page load.
        <a href={profile.href} className={profileStyle}>
          {profileContent}
        </a>
      )}
    </nav>
  );
}

/** A buyer's account, a seller's or staff member's own portal, or sign-in. */
function useProfileLink() {
  const { data: session, isPending } = authClient.useSession();
  // Known in the browser only, so the first render matches the server's.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted || isPending) return { href: "/account", isPage: true };
  if (!session?.user) {
    return { href: "/login?redirect=%2Faccount", isPage: false };
  }
  const portal = getPortalHomeUrl(session.user.role);
  return portal
    ? { href: portal, isPage: false }
    : { href: "/account", isPage: true };
}

function SearchSheet() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" aria-label="Search products" className={itemStyle}>
          <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Plus className="size-6" aria-hidden="true" />
          </span>
        </button>
      </SheetTrigger>
      {/* At the top, where the phone's keyboard does not cover it. */}
      <SheetContent side="top" className="gap-0 pb-4">
        <SheetHeader className="text-left">
          <SheetTitle>Search products</SheetTitle>
        </SheetHeader>
        <div className="px-4">
          <SheetSearch onSearch={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Its own part, so the categories load when the search opens. */
function SheetSearch({ onSearch }: { onSearch: () => void }) {
  const { data } = useCategoriesWithProducts(1);
  return (
    <HomeProductSearch
      categories={data?.categories ?? []}
      onSearch={onSearch}
      className="border-0 p-0 shadow-none sm:p-0"
    />
  );
}
