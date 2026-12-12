import CustomerDetailPage from "@/app/shop/(management)/dashboard/customers/[id]/page";
import { ShopDashboardShell } from "@/app/shop/(management)/dashboard/layout";

export default function DashboardCustomerDetailAliasPage() {
  return (
    <ShopDashboardShell>
      <CustomerDetailPage />
    </ShopDashboardShell>
  );
}
