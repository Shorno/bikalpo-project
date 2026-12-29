"use client";

import {
  type BannerPage,
  bannerPages,
} from "@bikalpo-project/api/lib/tolet-banner";
import Link from "next/link";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { PageBannerForm } from "@/components/admin/page-banner-form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const pages: Record<BannerPage, { label: string; href: string }> = {
  home: { label: "Home", href: "/" },
  "to-let": { label: "To-Let", href: "/to-let" },
  sellers: { label: "Sellers", href: "/stores" },
};

export default function PageBannersPage() {
  const [page, setPage] = useQueryState(
    "page",
    parseAsStringLiteral(bannerPages).withDefault("home"),
  );

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold">Page banners</h1>
      <Tabs value={page} onValueChange={(value) => setPage(value as BannerPage)}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            {bannerPages.map((value) => (
              <TabsTrigger key={value} value={value}>
                {pages[value].label}
              </TabsTrigger>
            ))}
          </TabsList>
          <Link
            href={pages[page].href}
            target="_blank"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Open the {pages[page].label} page
          </Link>
        </div>
        {bannerPages.map((value) => (
          <TabsContent
            key={value}
            value={value}
            // Keeps unsaved slides when the admin looks at the other page.
            forceMount
            className="mt-4 data-[state=inactive]:hidden"
          >
            <PageBannerForm page={value} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
