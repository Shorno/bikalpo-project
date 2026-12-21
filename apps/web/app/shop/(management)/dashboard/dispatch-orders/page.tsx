import { redirect } from "next/navigation";

/**
 * The retailer has no invoicing list (client 2026-12-21): the invoice is made
 * on the order. Old links land on the Order List, or on their order.
 */
export default async function DispatchOrdersRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const orderId = [query.orderId, query.order, query.id]
    .flat()
    .find((value) => value && /^\d+$/.test(value));
  redirect(
    orderId
      ? `/dashboard/incoming-orders/${orderId}`
      : "/dashboard/incoming-orders",
  );
}
