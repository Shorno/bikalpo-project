"use client";

import { HomeIcon, MenuIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import {
  type DashboardPortal,
  portalBasePath,
} from "@/components/dashboard/daybook/daybook-notifications";
import { useSidebar } from "@/components/ui/sidebar";

const itemClass =
  "flex flex-1 items-center justify-center text-muted-foreground active:bg-muted";

/**
 * Phone only: Home, + and Menu (client Daybook.pdf, 2026-12-22). The + opens
 * POS for now. Its height is `--phone-bar`, set on the dashboard shell, so
 * pages with their own bottom bar can sit above it.
 */
export function PhoneBottomBar({ portal }: { portal: DashboardPortal }) {
  const { setOpenMobile } = useSidebar();
  const base = portalBasePath(portal);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex h-(--phone-bar) border-t bg-background md:hidden print:hidden"
    >
      <Link aria-label="Home" className={itemClass} href={base}>
        <HomeIcon className="size-5" />
      </Link>
      <Link
        aria-label="New POS sale"
        className={itemClass}
        href={`${base}/pos`}
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <PlusIcon className="size-5" />
        </span>
      </Link>
      <button
        aria-label="Menu"
        className={itemClass}
        onClick={() => setOpenMobile(true)}
        type="button"
      >
        <MenuIcon className="size-5" />
      </button>
    </nav>
  );
}
