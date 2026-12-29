import type { ReactNode } from "react";
import { BuyerPhoneBarFrame } from "@/components/layout/buyer-phone-bar";
import { PublicHeader } from "@/components/layout/public-header";
import { ShopFooter } from "@/components/storefront/layout/shop-footer";

export default async function RetailerStorefrontLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <BuyerPhoneBarFrame>
      <PublicHeader />
      <main>{children}</main>
      <ShopFooter key={`footer-${slug}`} slug={slug} />
    </BuyerPhoneBarFrame>
  );
}
