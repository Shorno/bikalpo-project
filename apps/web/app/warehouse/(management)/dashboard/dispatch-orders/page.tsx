import { redirect } from "next/navigation";

/** Dispatch Orders became Invoicing (client 2026-12-14); old links land there. */
export default function DispatchOrdersRedirect() {
  redirect("/warehouse/dashboard/invoicing");
}
