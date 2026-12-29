import { notFound } from "next/navigation";
import { ConsumerOpenOrderPage } from "@/components/open-orders/consumer-open-order-page";

export default async function OpenOrderPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const orderId = Number((await params).orderId);
  if (!Number.isInteger(orderId) || orderId < 1) notFound();

  return <ConsumerOpenOrderPage orderId={orderId} />;
}
