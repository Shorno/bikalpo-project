import { BuyerPhoneBarFrame } from "@/components/layout/buyer-phone-bar";
import { LandingFooter } from "@/components/features/landing/landing-footer";
import { PublicHeader } from "@/components/layout/public-header";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <BuyerPhoneBarFrame>
      <PublicHeader />
      <main>{children}</main>
      <LandingFooter />
    </BuyerPhoneBarFrame>
  );
}
