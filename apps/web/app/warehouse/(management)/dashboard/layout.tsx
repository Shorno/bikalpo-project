import { NotificationBell } from "@/components/dashboard/notification-bell";
import { PhoneBottomBar } from "@/components/dashboard/phone-bottom-bar";
import { SiteHeader } from "@/components/dashboard/site-header";
import { WarehouseSidebar } from "@/components/dashboard/warehouse-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { requireRole } from "@/utils/auth";

export default async function WarehouseDashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await requireRole(["warehouse"]);

  return (
    <SidebarProvider
      className="max-md:[--phone-bar:3.5rem]"
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
    >
      <WarehouseSidebar variant="inset" />
      <SidebarInset>
        <SiteHeader actions={<NotificationBell portal="warehouse" />} />
        <div className="flex flex-1 flex-col max-md:pb-(--phone-bar)">
          <div className="@container/main flex flex-1 flex-col gap-2">
            <div className="flex flex-col gap-4 p-4 md:gap-6 md:p-6">
              {children}
            </div>
          </div>
        </div>
      </SidebarInset>
      <PhoneBottomBar portal="warehouse" />
    </SidebarProvider>
  );
}
