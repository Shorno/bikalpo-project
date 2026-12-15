import { redirect } from "next/navigation";

/**
 * Retailer estimates moved to the dashboard's Purchase Management →
 * Estimates (client 2026-12-14); old links land there.
 */
export default function AccountEstimatesPage() {
  redirect("/dashboard/estimates");
}
