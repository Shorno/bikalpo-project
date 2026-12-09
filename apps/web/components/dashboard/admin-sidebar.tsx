"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ActivityIcon,
  Boxes,
  Building2Icon,
  ClipboardListIcon,
  ContactIcon,
  DollarSignIcon,
  GiftIcon,
  HeadphonesIcon,
  ImageIcon,
  LayoutDashboardIcon,
  ListIcon,
  MapPinIcon,
  MegaphoneIcon,
  MonitorIcon,
  PackageIcon,
  PackagePlusIcon,
  ReceiptIcon,
  Settings2,
  ShoppingCartIcon,
  TruckIcon,
  Undo2Icon,
  Users2Icon,
  WarehouseIcon,
} from "lucide-react";
import { useMemo } from "react";
import { type NavGroup, NavGrouped } from "@/components/dashboard/nav-grouped";
import { NavUser } from "@/components/dashboard/nav-user";
import UserNavSkeleton from "@/components/dashboard/user-nav-skeleton";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar";
import { SidebarBrand } from "@/components/dashboard/sidebar-brand";
import { authClient } from "@/lib/auth-client";
import { ADMIN_BASE } from "@/lib/routes";
import { orpc } from "@/utils/orpc";

function getAdminNavGroups(pendingApplications = 0): NavGroup[] {
  return [
    // Client's order (2026-11-30): plain links, no section label; a group
    // opens to its pages. The sections below are re-ordered later.
    {
      label: "Main",
      hideLabel: true,
      items: [
        {
          title: "Overview",
          url: ADMIN_BASE,
          icon: LayoutDashboardIcon,
        },
        {
          title: "User Management",
          url: `${ADMIN_BASE}/user-overview/wholesalers`,
          icon: Users2Icon,
          activePrefixes: [`${ADMIN_BASE}/user-overview/`],
          items: [
            {
              title: "Wholesaler",
              url: `${ADMIN_BASE}/user-overview/wholesalers`,
              activePrefixes: [`${ADMIN_BASE}/user-overview/wholesalers`],
            },
            {
              title: "Retailer",
              url: `${ADMIN_BASE}/user-overview/retailers`,
              activePrefixes: [`${ADMIN_BASE}/user-overview/retailers`],
            },
            {
              title: "Consumer",
              url: `${ADMIN_BASE}/user-overview/consumers`,
              activePrefixes: [`${ADMIN_BASE}/user-overview/consumers`],
            },
            {
              title: "Request",
              url: `${ADMIN_BASE}/user-overview/approval`,
              badge: pendingApplications,
              activePrefixes: [`${ADMIN_BASE}/user-overview/approval`],
            },
          ],
        },
        {
          title: "Product Setup",
          url: `${ADMIN_BASE}/types`,
          icon: Boxes,
          items: [
            { title: "Type", url: `${ADMIN_BASE}/types` },
            { title: "Category", url: `${ADMIN_BASE}/categories` },
            { title: "Sub-Category", url: `${ADMIN_BASE}/subcategories` },
            { title: "Product", url: `${ADMIN_BASE}/core-products` },
            { title: "Brand", url: `${ADMIN_BASE}/brands` },
            { title: "Variant", url: `${ADMIN_BASE}/variant-options` },
            { title: "Setup Request", url: `${ADMIN_BASE}/setup-requests` },
          ],
        },
        {
          title: "Create Product",
          url: `${ADMIN_BASE}/products/new`,
          icon: PackagePlusIcon,
        },
        {
          title: "Products Catalog",
          url: `${ADMIN_BASE}/products`,
          icon: PackageIcon,
        },
        {
          title: "Product Preview",
          url: `${ADMIN_BASE}/web-view`,
          icon: MonitorIcon,
        },
        {
          title: "Pricing",
          url: `${ADMIN_BASE}/product-price`,
          icon: DollarSignIcon,
        },
      ],
    },
    {
      label: "Product System",
      items: [
        {
          title: "Inventory Rules",
          url: `${ADMIN_BASE}/product-rule-settings`,
          icon: Settings2,
        },
        {
          title: "Variant Attributes",
          url: `${ADMIN_BASE}/variant-attributes`,
          icon: ListIcon,
        },
        {
          title: "Customer Home Tabs",
          url: `${ADMIN_BASE}/customer-home-tabs`,
          icon: ListIcon,
        },
      ],
    },
    {
      label: "Sales",
      items: [
        {
          title: "Orders",
          url: `${ADMIN_BASE}/orders`,
          icon: ShoppingCartIcon,
        },
        {
          title: "Invoices",
          url: `${ADMIN_BASE}/invoices`,
          icon: ReceiptIcon,
          items: [
            { title: "All Invoices", url: `${ADMIN_BASE}/invoices` },
            { title: "Estimates", url: `${ADMIN_BASE}/estimates` },
          ],
        },
        {
          title: "Customers",
          url: `${ADMIN_BASE}/customers`,
          icon: ContactIcon,
        },
      ],
    },
    {
      label: "Operations",
      items: [
        {
          title: "Areas",
          url: `${ADMIN_BASE}/areas`,
          icon: MapPinIcon,
          items: [
            { title: "All Areas", url: `${ADMIN_BASE}/areas` },
            { title: "Area Analytics", url: `${ADMIN_BASE}/area-analytics` },
          ],
        },
        {
          title: "Delivery",
          url: `${ADMIN_BASE}/delivery`,
          icon: TruckIcon,
          items: [
            { title: "Deliveries", url: `${ADMIN_BASE}/delivery` },
            { title: "Delivery Rules", url: `${ADMIN_BASE}/delivery-rules` },
          ],
        },
        {
          title: "Returns",
          url: `${ADMIN_BASE}/returns`,
          icon: Undo2Icon,
        },
      ],
    },
    {
      label: "Customer Service",
      items: [
        {
          title: "Item Requests",
          url: `${ADMIN_BASE}/item-requests`,
          icon: ClipboardListIcon,
        },
        {
          title: "Support & Complaints",
          url: `${ADMIN_BASE}/tickets`,
          icon: HeadphonesIcon,
          items: [
            { title: "Support Tickets", url: `${ADMIN_BASE}/tickets` },
            { title: "Complaints", url: `${ADMIN_BASE}/complaints` },
          ],
        },
        {
          title: "Announcements",
          url: `${ADMIN_BASE}/announcements`,
          icon: MegaphoneIcon,
          items: [
            { title: "Announcements", url: `${ADMIN_BASE}/announcements` },
            { title: "Brand Updates", url: `${ADMIN_BASE}/brand-updates` },
          ],
        },
        {
          title: "Offer Structures",
          url: `${ADMIN_BASE}/offers`,
          icon: GiftIcon,
        },
      ],
    },
    {
      label: "People Management",
      items: [
        {
          title: "Assignments",
          url: `${ADMIN_BASE}/warehouse-assignments`,
          icon: WarehouseIcon,
          items: [
            {
              title: "Warehouse Assignments",
              url: `${ADMIN_BASE}/warehouse-assignments`,
            },
            {
              title: "Shop Category Assignments",
              url: `${ADMIN_BASE}/shop-category-assignments`,
            },
          ],
        },
        {
          title: "Salesmen",
          url: `${ADMIN_BASE}/salesmen`,
          icon: Users2Icon,
        },
        {
          title: "Deliverymen",
          url: `${ADMIN_BASE}/deliverymen`,
          icon: TruckIcon,
        },
      ],
    },
    {
      label: "To-Let",
      items: [
        {
          title: "Banner & Title",
          url: `${ADMIN_BASE}/to-let`,
          icon: ImageIcon,
        },
        {
          title: "Units",
          url: `${ADMIN_BASE}/to-let/units`,
          icon: Building2Icon,
        },
      ],
    },
    {
      label: "Marketing",
      items: [
        {
          title: "Marketing",
          url: `${ADMIN_BASE}/marketing`,
          icon: ImageIcon,
          items: [
            { title: "Material Requests", url: `${ADMIN_BASE}/marketing` },
            {
              title: "Materials & Designs",
              url: `${ADMIN_BASE}/marketing/materials`,
            },
          ],
        },
      ],
    },
    {
      label: "Reports & Analytics",
      items: [
        {
          title: "Sales Reports",
          url: `${ADMIN_BASE}/sales-reports`,
          icon: DollarSignIcon,
        },
        {
          title: "Employee Performance",
          url: `${ADMIN_BASE}/employee-performance`,
          icon: Users2Icon,
        },
      ],
    },
    {
      label: "Audit Management",
      items: [
        {
          title: "System Activity",
          url: `${ADMIN_BASE}/audit`,
          icon: ActivityIcon,
        },
      ],
    },
    {
      label: "Landing Page",
      items: [
        {
          title: "Packages",
          url: `${ADMIN_BASE}/packages`,
          icon: PackageIcon,
        },
      ],
    },
    {
      label: "Referral & Rewards",
      items: [
        {
          title: "Referral & Rewards",
          url: `${ADMIN_BASE}/invite-tracking`,
          icon: GiftIcon,
          items: [
            { title: "Invite Tracking", url: `${ADMIN_BASE}/invite-tracking` },
            { title: "Admin Invites", url: `${ADMIN_BASE}/admin-invites` },
            { title: "Rewards", url: `${ADMIN_BASE}/rewards` },
          ],
        },
      ],
    },
  ];
}

export function AdminSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const { data, isPending } = authClient.useSession();
  const { data: dashboardData } = useQuery({
    ...orpc.dashboard.getStats.queryOptions(),
    staleTime: 60_000,
  });

  const adminNavGroups = useMemo(
    () => getAdminNavGroups(dashboardData?.stats?.pendingApplications ?? 0),
    [dashboardData?.stats?.pendingApplications],
  );

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarBrand href="/" name="Bikalpo" logo="/logos/bikalpo-logo.jpg" />
      </SidebarHeader>
      <SidebarContent className="mt-4 thin-scrollbar">
        <NavGrouped groups={adminNavGroups} />
      </SidebarContent>
      <SidebarFooter>
        {isPending || !data ? (
          <UserNavSkeleton />
        ) : (
          <NavUser session={data as any} />
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
