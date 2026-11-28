"use client";

import Link from "next/link";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

/**
 * Top of every dashboard sidebar (client review, 2026-11-28): the
 * business's logo first, then its name. No "Bikalpo" tag and no
 * "Dashboard" line.
 */
export function SidebarBrand({
  name,
  logo,
  href,
}: {
  name: string;
  logo?: string | null;
  href: string;
}) {
  const initial = name.trim().charAt(0).toUpperCase() || "B";
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton asChild className="h-auto py-2">
          <Link href={href} className="flex items-center gap-2.5">
            {logo ? (
              // biome-ignore lint/performance/noImgElement: logos come from several hosts
              <img
                src={logo}
                alt=""
                className="size-9 shrink-0 rounded-lg border object-cover"
              />
            ) : (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-base font-bold text-primary-foreground">
                {initial}
              </span>
            )}
            <span className="min-w-0 truncate text-base font-bold">{name}</span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
