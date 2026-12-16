import { notFound } from "next/navigation";

import { OfferEditor } from "@/components/features/offers/offer-editor";

export default async function EditOfferPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isInteger(offerId) || offerId <= 0) notFound();
  return <OfferEditor portal="warehouse" offerId={offerId} />;
}
