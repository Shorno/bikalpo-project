import { redirect } from "next/navigation";

/** A connected wholesaler opens from the Suppliers list now (client 2026-12-14). */
export default async function ConnectedSupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/warehouse/dashboard/suppliers/${id}`);
}
