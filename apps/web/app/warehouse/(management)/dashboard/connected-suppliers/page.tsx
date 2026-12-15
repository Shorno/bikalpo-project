import { redirect } from "next/navigation";

/** Connected wholesalers now sit in the one Suppliers list (client 2026-12-14). */
export default function ConnectedSuppliersPage() {
  redirect("/warehouse/dashboard/suppliers");
}
