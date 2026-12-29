import type { ReactNode } from "react";
import { LandingFooter } from "@/components/features/landing/landing-footer";
import { ShopNavbar } from "@/components/shop/layout/customer-navbar";

export default function StorefrontLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-[#f8f9fa]">
      <ShopNavbar />
      <main className="flex-1">{children}</main>
      <LandingFooter />
    </div>
  );
}
