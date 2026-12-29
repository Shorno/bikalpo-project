import { redirect } from "next/navigation";

/** Moved into the account pages; old links still work. */
export default async function OldOpenOrderPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  redirect(`/account/open-orders/${encodeURIComponent(orderId)}`);
}
