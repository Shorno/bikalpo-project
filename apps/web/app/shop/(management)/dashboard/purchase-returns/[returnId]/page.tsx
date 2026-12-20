import { BuyerCreateReturnForm } from "@/components/features/returns/buyer-create-return-form";

export default async function Page({
  params,
}: {
  params: Promise<{ returnId: string }>;
}) {
  const { returnId } = await params;
  return <BuyerCreateReturnForm returnId={Number(returnId)} readOnly />;
}