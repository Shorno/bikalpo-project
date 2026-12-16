"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ComponentProps, useEffect } from "react";
import { canGoBackInApp, syncHistoryIndex } from "@/lib/navigation-history";

/**
 * A page's Back link that behaves like the browser's Back button: it returns
 * to the page the user came from (client 2026-12-17). `href` is only the
 * fallback, used when the page was opened directly or the previous page is a
 * form. It stays a real link, so opening it in a new tab still works.
 */
export function BackLink({
  href,
  onClick,
  ...props
}: ComponentProps<typeof Link>) {
  const router = useRouter();
  return (
    <Link
      href={href}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        // Let Ctrl/Cmd/Shift/middle clicks open the fallback as usual.
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        if (canGoBackInApp()) {
          event.preventDefault();
          router.back();
        }
      }}
    />
  );
}

/** Gives each history entry its index; mounted once in the app providers. */
export function HistoryIndexTracker() {
  const pathname = usePathname();
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs per route change
  useEffect(() => {
    syncHistoryIndex();
  }, [pathname]);
  return null;
}
