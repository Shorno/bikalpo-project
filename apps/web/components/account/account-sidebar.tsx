"use client";

import { ChevronDown, LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import {
  type AccountAudience,
  type AccountNavigationItem,
  createPropertyNavigationItems,
  getAccountNavigation,
  TO_LET_ALERTS_HREF,
} from "@/components/account/account-navigation";
import { Button } from "@/components/ui/button";
import { useToLetPropertyNavigation } from "@/hooks/use-to-let-property-api";
import { useToLetAlertNotifications } from "@/hooks/use-to-let-rental-api";
import { authClient } from "@/lib/auth-client";
import { redirectToRootLogin } from "@/lib/auth-routing";
import { cn } from "@/lib/utils";

export type AccountSidebarProps = {
  displayName: string;
  audience: AccountAudience;
};

type AccountNavigationProps = AccountSidebarProps & {
  className?: string;
  /** Closes the menu the links are in. */
  onNavigate?: () => void;
};

/** The account links and Log out. */
export function AccountNavigation({
  displayName,
  audience,
  className,
  onNavigate,
}: AccountNavigationProps) {
  const id = useId();
  const pathname = usePathname();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const propertyNavigation = useToLetPropertyNavigation();
  // The browser can know the session before the server's page is taken over,
  // so the To-Let links wait for that.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const alertNotifications = useToLetAlertNotifications(
    propertyNavigation.isConsumer,
  );
  const unreadAlerts = alertNotifications.data?.unreadCount ?? 0;

  const sections = useMemo(
    () =>
      getAccountNavigation(audience).map((section) =>
        section.id === "to-let" && mounted && propertyNavigation.isConsumer
          ? {
              ...section,
              items: [
                ...section.items,
                ...createPropertyNavigationItems(propertyNavigation),
              ],
            }
          : section,
      ),
    [audience, mounted, propertyNavigation],
  );

  const handleLogout = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    try {
      await authClient.signOut({
        fetchOptions: { onSuccess: () => redirectToRootLogin() },
      });
    } finally {
      setIsLoggingOut(false);
    }
  };

  const renderNavigationItem = (item: AccountNavigationItem) => {
    const isActive =
      pathname === item.href ||
      (!item.exact && pathname.startsWith(`${item.href}/`)) ||
      (item.also !== undefined && pathname.startsWith(`${item.also}/`));
    const Icon = item.icon;

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        onClick={onNavigate}
        className={cn(
          "flex min-h-11 items-center gap-2.5 rounded-md px-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
          isActive
            ? "bg-primary/10 font-medium text-primary"
            : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950",
        )}
      >
        <Icon
          className={cn(
            "size-4 shrink-0",
            isActive ? "text-primary" : "text-zinc-400",
          )}
          aria-hidden="true"
        />
        <span>{item.label}</span>
        {item.href === TO_LET_ALERTS_HREF && unreadAlerts > 0 ? (
          <span
            className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-foreground"
            aria-label={`${unreadAlerts} unread alerts`}
          >
            {unreadAlerts > 99 ? "99+" : unreadAlerts}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Account navigation"
      className={cn(
        "overflow-hidden rounded-lg border border-zinc-200 bg-white",
        className,
      )}
    >
      <div className="border-b border-zinc-200 px-4 py-4">
        <p className="text-sm font-semibold text-zinc-950">
          Hello, {displayName}
        </p>
      </div>

      <div className="space-y-5 px-3 py-4">
        {sections.map((section) => (
          <section key={section.id} aria-labelledby={`${id}-${section.id}`}>
            <h2
              id={`${id}-${section.id}`}
              className="px-2 text-[13px] font-semibold text-zinc-950"
            >
              {section.label}
            </h2>
            <div className="mt-1.5 space-y-0.5">
              {section.items.map(renderNavigationItem)}
            </div>
          </section>
        ))}
      </div>

      <div className="border-t border-zinc-200 p-3">
        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          aria-busy={isLoggingOut}
          className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 text-sm font-medium text-red-600 outline-none transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1 disabled:cursor-wait disabled:opacity-60"
        >
          <LogOut className="size-4" aria-hidden="true" />
          {isLoggingOut ? "Logging out…" : "Log out"}
        </button>
      </div>
    </nav>
  );
}

/** The account menu beside the page; smaller screens open it with a button. */
export function AccountSidebar({ displayName, audience }: AccountSidebarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // The buyer pages have it behind the header's ☰ (SiteMenu).
  if (audience === "consumer") {
    return (
      <aside className="hidden lg:sticky lg:top-24 lg:block lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:[scrollbar-width:thin]">
        <AccountNavigation displayName={displayName} audience={audience} />
      </aside>
    );
  }

  return (
    <aside className="w-full lg:sticky lg:top-24">
      <Button
        type="button"
        variant="outline"
        className="mb-3 flex min-h-11 w-full items-center justify-between rounded-lg border-zinc-200 bg-white px-4 text-zinc-900 lg:hidden"
        aria-expanded={mobileMenuOpen}
        aria-controls="account-navigation"
        onClick={() => setMobileMenuOpen((open) => !open)}
      >
        <span className="inline-flex items-center gap-2">
          <Menu className="size-4" aria-hidden="true" />
          Account menu
        </span>
        <ChevronDown
          className={cn(
            "size-4 transition-transform duration-200",
            mobileMenuOpen && "rotate-180",
          )}
          aria-hidden="true"
        />
      </Button>

      <div
        id="account-navigation"
        className={cn(mobileMenuOpen ? "block" : "hidden", "lg:block")}
      >
        <AccountNavigation
          displayName={displayName}
          audience={audience}
          onNavigate={() => setMobileMenuOpen(false)}
        />
      </div>
    </aside>
  );
}
