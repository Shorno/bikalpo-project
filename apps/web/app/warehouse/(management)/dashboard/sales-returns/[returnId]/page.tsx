import { SellerBuyerReturnForm } from "@/components/features/returns/seller-buyer-return-form";

export default async function Page({
  params,
}: {
  params: Promise<{ returnId: string }>;
}) {
  const { returnId } = await params;
  return <SellerBuyerReturnForm returnId={Number(returnId)} />;
}