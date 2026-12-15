"use client";

import { useQuery } from "@tanstack/react-query";
import {
  BarChart3Icon,
  BookOpenIcon,
  BoxesIcon,
  CalculatorIcon,
  ClipboardIcon,
  ClipboardListIcon,
  CreditCardIcon,
  FileTextIcon,
  InboxIcon,
  LayoutDashboardIcon,
  LifeBuoyIcon,
  MapPinIcon,
  MegaphoneIcon,
  NetworkIcon,
  PackageIcon,
  PackagePlusIcon,
  PackageSearchIcon,
  PercentIcon,
  RotateCcwIcon,
  SettingsIcon,
  ShieldIcon,
  ShoppingCartIcon,
  StoreIcon,
  TagIcon,
  TrendingDownIcon,
  TruckIcon,
  UserCheckIcon,
  UsersIcon,
  WalletIcon,
  WarehouseIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { type NavGroup, NavGrouped } from "@/components/dashboard/nav-grouped";
import { NavUser } from "@/components/dashboard/nav-user";
import { SidebarBrand } from "@/components/dashboard/sidebar-brand";
import UserNavSkeleton from "@/components/dashboard/user-nav-skeleton";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar";
import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

const WH = "/warehouse/dashboard";

const warehouseNavGroups: NavGroup[] = [
  // Client's order (2026-11-30): plain links, no section label; a group
  // opens to its pages. The sections below are re-ordered later.
  {
    label: "Main",
    hideLabel: true,
    items: [
      { title: "Dashboard", url: WH, icon: LayoutDashboardIcon },
      { title: "Product Catalog", url: `${WH}/catalog`, icon: TagIcon },
      { title: "Products", url: `${WH}/products`, icon: PackageIcon },
      {
        title: "Create Product",
        url: `${WH}/catalog/add/new`,
        icon: PackagePlusIcon,
      },
      { title: "Pricing", url: `${WH}/pricing`, icon: WalletIcon },
      {
        title: "Inventory",
        url: `${WH}/stock/live`,
        icon: WarehouseIcon,
        items: [
          { title: "Stock", url: `${WH}/stock/live` },
          { title: "Expired Products", url: `${WH}/stock/expired` },
          { title: "Empty Pack", url: `${WH}/stock/empty-pack` },
        ],
      },
      {
        title: "Stock Control",
        url: `${WH}/stock/add`,
        icon: BoxesIcon,
        items: [
          { title: "Add Stock", url: `${WH}/stock/add` },
          { title: "Damage", url: `${WH}/damage` },
        ],
      },
      // Right after Stock Control, as on the retailer panel (client, 2026-12).
      {
        title: "Purchase Management",
        url: `${WH}/purchases`,
        icon: ShoppingCartIcon,
        items: [
          { title: "Purchase Orders", url: `${WH}/purchases` },
          { title: "Quick Purchase", url: `${WH}/quick-purchase` },
          // Estimates suppliers sent this wholesaler (client 2026-12-14).
          { title: "Estimates", url: `${WH}/estimates/received` },
          // Other wholesalers it buys from, as on the retailer panel.
          { title: "Warehouses", url: `${WH}/warehouses` },
        ],
      },
      // Right after Purchase Management (user, 2026-12-15): the estimates
      // this wholesaler sends, and making a new one.
      {
        title: "Sales Management",
        url: `${WH}/estimates`,
        icon: FileTextIcon,
        items: [
          { title: "Estimates", url: `${WH}/estimates` },
          { title: "Create Estimate", url: `${WH}/estimates/create` },
        ],
      },
      {
        // The people the wholesaler deals with (client layout, 2026-12-13).
        title: "Contacts",
        url: `${WH}/customers`,
        icon: UsersIcon,
        items: [
          { title: "Customers", url: `${WH}/customers` },
          { title: "Suppliers", url: `${WH}/suppliers` },
          { title: "Follow", url: `${WH}/following` },
        ],
      },
    ],
  },
  {
    label: "More Inventory",
    items: [
      { title: "My Store", url: `${WH}/store`, icon: StoreIcon },
      {
        title: "Catalog Requests",
        url: `${WH}/catalog/requests`,
        icon: ClipboardListIcon,
      },
      {
        title: "Inventory Management",
        url: `${WH}/inventory`,
        icon: ClipboardIcon,
      },
      {
        title: "Stock Tools",
        url: `${WH}/stock`,
        icon: BoxesIcon,
        items: [
          { title: "Stock Overview", url: `${WH}/stock` },
          { title: "Batch", url: `${WH}/stock/batch` },
          { title: "Brands", url: `${WH}/stock/brands` },
          { title: "Carton Tracking", url: `${WH}/carton-tracking` },
          { title: "Stock Adjustment", url: `${WH}/stock-adjustment` },
          { title: "Unit/Carton Inventory", url: `${WH}/stock/unit-carton` },
        ],
      },
    ],
  },
  {
    label: "Supply Management",
    items: [
      {
        title: "Order Management",
        url: `${WH}/order-management`,
        icon: InboxIcon,
      },
      {
        // Dispatch Orders became Invoicing (client 2026-12-14).
        title: "Invoicing",
        url: `${WH}/invoicing`,
        icon: TruckIcon,
      },
      {
        title: "Delivery Management",
        url: `${WH}/delivery-management`,
        icon: PackageSearchIcon,
      },
      {
        title: "Delivery Tracking",
        url: `${WH}/delivery-tracking`,
        icon: PackageSearchIcon,
      },
      {
        title: "Delivery Areas",
        url: `${WH}/delivery-management/areas`,
        icon: MapPinIcon,
      },
      { title: "Returns", url: `${WH}/returns`, icon: RotateCcwIcon },
    ],
  },
  {
    label: "Sales Management",
    items: [
      { title: "POS", url: `${WH}/pos`, icon: CalculatorIcon },
      { title: "Sales", url: `${WH}/sales`, icon: ShoppingCartIcon },
      {
        title: "Sales History",
        url: `${WH}/sales-history`,
        icon: FileTextIcon,
      },
      { title: "Daybook", url: `${WH}/daybook`, icon: BookOpenIcon },
    ],
  },
  {
    label: "Team Management",
    items: [
      { title: "Sales Team", url: `${WH}/sales-team`, icon: UserCheckIcon },
      { title: "Delivery Team", url: `${WH}/delivery-team`, icon: TruckIcon },
      {
        title: "Rider Assignment",
        url: `${WH}/delivery-team/assignment`,
        icon: UserCheckIcon,
      },
      {
        title: "Assign Orders",
        url: `${WH}/delivery-team/assignments`,
        icon: ClipboardListIcon,
      },
      {
        title: "Staff Performance",
        url: `${WH}/staff-performance`,
        icon: BarChart3Icon,
      },
    ],
  },
  {
    label: "Network Stores",
    items: [
      {
        title: "Connected Stores",
        url: `${WH}/connected-stores`,
        icon: NetworkIcon,
      },
      {
        title: "Store Requests",
        url: `${WH}/store-requests`,
        icon: InboxIcon,
      },
      {
        title: "Warehouse Requests",
        url: `${WH}/supplier-requests`,
        icon: WarehouseIcon,
      },
      {
        title: "Connected Suppliers",
        url: `${WH}/connected-suppliers`,
        icon: UsersIcon,
      },
    ],
  },
  {
    label: "Promotions & Marketing",
    items: [
      {
        title: "Promo Campaigns",
        url: `${WH}/promo-campaigns`,
        icon: MegaphoneIcon,
      },
      {
        title: "Discount Offers",
        url: `${WH}/discount-offers`,
        icon: PercentIcon,
      },
      {
        title: "Marketing Materials",
        url: `${WH}/marketing-materials`,
        icon: PackageIcon,
      },
    ],
  },
  {
    label: "Reports",
    items: [
      {
        title: "Inventory Report",
        url: `${WH}/reports/inventory`,
        icon: ClipboardIcon,
      },
      {
        title: "Supply Report",
        url: `${WH}/reports/supply`,
        icon: TruckIcon,
      },
      {
        title: "Purchase Report",
        url: `${WH}/reports/purchase`,
        icon: FileTextIcon,
      },
      {
        title: "Team Performance",
        url: `${WH}/reports/team-performance`,
        icon: BarChart3Icon,
      },
    ],
  },
  {
    label: "Finance & Accounts",
    items: [
      {
        title: "Financial Overview (KPI)",
        url: `${WH}/finance`,
        icon: WalletIcon,
      },
      { title: "Income", url: `${WH}/finance/income`, icon: WalletIcon },
      {
        title: "Expenses",
        url: `${WH}/finance/expenses`,
        icon: TrendingDownIcon,
      },
      {
        title: "Receivable",
        url: `${WH}/finance/receivable`,
        icon: CreditCardIcon,
      },
      {
        title: "Payable",
        url: `${WH}/finance/payable`,
        icon: CreditCardIcon,
      },
      {
        title: "Transactions",
        url: `${WH}/transactions`,
        icon: CreditCardIcon,
      },
      {
        title: "Accounts",
        url: `${WH}/payment-accounts`,
        icon: CreditCardIcon,
      },
      { title: "Ledger", url: `${WH}/finance/ledger`, icon: FileTextIcon },
      {
        title: "Cash Collection",
        url: `${WH}/finance/cash-collection`,
        icon: WalletIcon,
      },
      {
        title: "Profit & Loss (Simple)",
        url: `${WH}/finance/profit-loss`,
        icon: BarChart3Icon,
      },
      {
        title: "Balance Sheet",
        url: `${WH}/finance/balance-sheet`,
        icon: FileTextIcon,
      },
      {
        title: "Categories",
        url: `${WH}/finance/categories`,
        icon: TagIcon,
      },
      {
        title: "Ledger / Trial Balance (Hidden / Advanced)",
        url: `${WH}/finance/trial-balance`,
        icon: FileTextIcon,
      },
    ],
  },
  {
    label: "Settings",
    items: [
      {
        title: "Warehouse Profile",
        url: `${WH}/settings`,
        icon: SettingsIcon,
      },
      {
        title: "Payment Accounts",
        url: `${WH}/payment-accounts`,
        icon: CreditCardIcon,
      },
      { title: "User Roles", url: `${WH}/user-roles`, icon: ShieldIcon },
      {
        title: "Support & Help",
        url: `${WH}/support`,
        icon: LifeBuoyIcon,
        items: [
          { title: "Live Support", url: `${WH}/support/live` },
          { title: "My Tickets", url: `${WH}/support` },
          { title: "Complaint", url: `${WH}/support/complaints` },
          { title: "Help Center", url: `${WH}/support/help-center` },
          { title: "Emergency Contact", url: `${WH}/support/emergency` },
        ],
      },
    ],
  },
];

export function WarehouseSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const { data, isPending } = authClient.useSession();
  const [hasMounted, setHasMounted] = useState(false);
  const { data: estimateApprovalData } = useQuery({
    queryKey: ["warehouseEstimate", "pendingApprovalCount"],
    queryFn: () => orpc.warehouseEstimate.getPendingApprovalCount.call({}),
    enabled: hasMounted && !isPending && !!data?.user,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  const pendingEstimateApprovalCount =
    estimateApprovalData?.pendingApprovalCount ?? 0;
  const warehouseNavGroupsWithBadges = useMemo(
    () =>
      warehouseNavGroups.map((group) => {
        if (group.label !== "Sales Management") return group;

        return {
          ...group,
          items: group.items.map((item) =>
            item.title === "Estimate Management"
              ? { ...item, badge: pendingEstimateApprovalCount }
              : item,
          ),
        };
      }),
    [pendingEstimateApprovalCount],
  );

  useEffect(() => {
    setHasMounted(true);
  }, []);

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarBrand
          href="/"
          name={
            hasMounted
              ? (data?.user as any)?.warehouseName || "My Warehouse"
              : "My Warehouse"
          }
          logo={
            hasMounted
              ? (data?.user as any)?.shopLogo || data?.user?.image
              : null
          }
        />
      </SidebarHeader>
      <SidebarContent className="mt-4 thin-scrollbar">
        <NavGrouped groups={warehouseNavGroupsWithBadges} />
      </SidebarContent>
      <SidebarFooter>
        {!hasMounted || isPending || !data ? (
          <UserNavSkeleton />
        ) : (
          <NavUser session={data as any} />
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
