"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AccountNavigation } from "@/components/account/account-sidebar";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useCategoriesWithProducts } from "@/hooks/use-customer-api";
import { authClient } from "@/lib/auth-client";
import { withCustomerStorefrontPreview } from "@/lib/customer-storefront-preview";
import { cn } from "@/lib/utils";

/**
 * The ☰ of the buyer pages: the categories, or the account menu while the
 * buyer is on their account pages (client's landing page drawing).
 */
export function SiteMenu({ previewMode = false }: { previewMode?: boolean }) {
  const pathname = usePathname();
  const { data: session } = authClient.useSession();
  const [open, setOpen] = useState(false);
  const isAccount = pathname === "/account" || pathname.startsWith("/account/");
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          // A computer shows the account menu beside the page already.
          className={cn(isAccount && "lg:hidden")}
          aria-label={isAccount ? "Open account menu" : "Open categories"}
        >
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[85vw] max-w-80 gap-0 p-0">
        <SheetHeader className="border-b px-5 py-5 text-left">
          <SheetTitle>{isAccount ? "My account" : "Categories"}</SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isAccount ? (
            <AccountNavigation
              displayName={session?.user.name || "there"}
              audience="consumer"
              onNavigate={close}
              className="rounded-none border-0"
            />
          ) : (
            <CategoryLinks previewMode={previewMode} onNavigate={close} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Loaded when the menu opens: only categories a buyer finds products in. */
function CategoryLinks({
  previewMode,
  onNavigate,
}: {
  previewMode: boolean;
  onNavigate: () => void;
}) {
  const { data, isPending, isError, refetch } = useCategoriesWithProducts(1);

  if (isPending) {
    return (
      <div className="space-y-3 p-5" role="status" aria-label="Loading">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-6 w-2/3" />
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <div className="space-y-3 p-5">
        <p>The categories could not be loaded.</p>
        <Button variant="outline" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const links = [
    { name: "All products", href: "/products" },
    ...data.categories.map(({ name, slug }) => ({
      name,
      href: `/products?category=${slug}`,
    })),
  ];
  return (
    <nav aria-label="Categories" className="p-2">
      {links.map(({ name, href }) => (
        <Link
          key={href}
          href={withCustomerStorefrontPreview(href, previewMode)}
          onClick={onNavigate}
          className="flex min-h-11 items-center rounded-md px-3 text-base font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
