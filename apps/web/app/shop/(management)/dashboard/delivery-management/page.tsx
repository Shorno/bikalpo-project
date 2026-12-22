import { redirect } from "next/navigation";

/** Delivery Management became the Delivery page (client 2026-12-23). */
export default function DeliveryManagementRedirect() {
  redirect("/dashboard/delivery");
}
