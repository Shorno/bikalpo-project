import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDeliverySubdomainUrl } from "@/lib/delivery-routing";
import { getRequestOrigin } from "@/lib/portal-urls";

export default async function LegacyDeliverymanDashboardRedirect() {
  const origin = getRequestOrigin(await headers());
  redirect(`${getDeliverySubdomainUrl(origin)}/dashboard`);
}
