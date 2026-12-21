import { redirect } from "next/navigation";

/** An old Dispatch Orders link to one order opens that order. */
export default async function DispatchOrderRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(
    /^\d+$/.test(id)
      ? `/dashboard/incoming-orders/${id}`
      : "/dashboard/incoming-orders",
  );
}
