import { redirect } from "next/navigation";

/** Old Account → Estimates links open the estimate in the dashboard (client 2026-12-14). */
export default async function AccountEstimateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/dashboard/estimates/${encodeURIComponent(id)}`);
}
