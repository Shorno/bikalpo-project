import { redirect } from "next/navigation";

/** Old links: checkout now opens the order page itself (client 2027-01-02). */
export default async function OrderConfirmationPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  redirect(`/account/orders/${orderNumber}`);
}
