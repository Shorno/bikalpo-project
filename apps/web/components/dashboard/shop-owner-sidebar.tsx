"use client";

import type { ShopPermissionMap } from "@bikalpo-project/auth/shop-permissions";
import { canPermissionMapAccessPath } from "@bikalpo-project/auth/shop-permissions";
import {
  ArrowRightLeftIcon,
  BarChart3Icon,
  BookOpenIcon,
  BoxesIcon,
  CalendarDaysIcon,
  ClipboardListIcon,
  CreditCardIcon,
  DollarSignIcon,
  FileTextIcon,
  GiftIcon,
  HeadphonesIcon,
  LayoutDashboardIcon,
  MegaphoneIcon,
  PackageIcon,
  PlusCircleIcon,
  ReceiptIcon,
  SettingsIcon,
  ShoppingCartIcon,
  SmartphoneIcon,
  StoreIcon,
  TagIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TruckIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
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
import { useShopMyAccess } from "@/hooks/use-shop-staff-api";
import { authClient } from "@/lib/auth-client";

const D = "/dashboard";

const shopOwnerNavGroups: NavGroup[] = [
  // Client's order (2026-11-30): plain links, no section label; a group
  // opens to its pages. The sections below are re-ordered later.
  {
    label: "Main",
    hideLabel: true,
    items: [
      { title: "Dashboard", url: D, icon: LayoutDashboardIcon },
      {
        title: "Product Catalog",
        url: `${D}/product-catalog`,
        icon: BookOpenIcon,
      },
      { title: "Products", url: `${D}/products`, icon: BoxesIcon },
      {
        title: "Create Product",
        url: `${D}/product-catalog/add/new`,
        icon: PlusCircleIcon,
      },
      { title: "Pricing", url: `${D}/pricing`, icon: TagIcon },
      {
        title: "Inventory",
        url: `${D}/stock/live`,
        icon: PackageIcon,
        items: [
          { title: "Stock", url: `${D}/stock/live` },
          { title: "Expired Products", url: `${D}/stock/expired` },
          { title: "Empty Pack", url: `${D}/stock/empty-pack` },
        ],
      },
      {
        title: "Stock Control",
        url: `${D}/stock/add`,
        icon: ClipboardListIcon,
        items: [
          { title: "Add Stock", url: `${D}/stock/add` },
          { title: "Batch", url: `${D}/stock/batch` },
          { title: "Damage", url: `${D}/damage` },
        ],
      },
      // Right after Stock Control (client, 2026-12).
      {
        title: "Purchase Management",
        url: `${D}/orders`,
        icon: ShoppingCartIcon,
        // Client's sidebar list (2026-12-19): Purchase Orders, Purchase
        // Return, Purchase Estimate. Order Tracking left the sidebar; the
        // Daybook still links to it.
        items: [
          { title: "Purchase Orders", url: `${D}/orders` },
          // Invoices its suppliers took back, view only (client 2026-12-18).
          { title: "Purchase Return", url: `${D}/purchase-returns` },
          // Estimates wholesalers sent: Accept or Reject (client 2026-12-14).
          { title: "Purchase Estimate", url: `${D}/estimates` },
        ],
      },
      {
        // The day's work (client's sidebar list, 2026-12-19).
        title: "Daily Operation",
        url: `${D}/daybook`,
        icon: CalendarDaysIcon,
        items: [{ title: "Daybook", url: `${D}/daybook` }],
      },
      {
        // Client's sidebar list (2026-12-23), as on the wholesaler.
        title: "Sales Management",
        url: `${D}/sales`,
        icon: FileTextIcon,
        items: [
          // Its customers' orders (client 2026-12-23).
          {
            title: "Orders",
            url: `${D}/incoming-orders`,
            activePrefixes: [`${D}/incoming-orders/`],
          },
          // Their invoices, still to deliver first (client 2026-12-23).
          {
            title: "Delivery",
            url: `${D}/delivery`,
            activePrefixes: [`${D}/delivery/`],
          },
          { title: "Sales", url: `${D}/sales` },
          // Invoices its consumers returned (client 2026-12-18).
          { title: "Sales Return", url: `${D}/sales-returns` },
        ],
      },
      {
        // The people the shop deals with (client layout, 2026-12-13).
        title: "Contacts",
        url: `${D}/customers`,
        icon: UsersIcon,
        items: [
          { title: "Customers", url: `${D}/customers` },
          { title: "Suppliers", url: `${D}/suppliers` },
          { title: "Follow", url: `${D}/following` },
        ],
      },
      {
        // Client's sidebar list (2026-12-21): Marketing, Offers, Offer
        // Performance.
        title: "Marketing & Support",
        url: `${D}/promotions`,
        icon: MegaphoneIcon,
        items: [
          { title: "Marketing", url: `${D}/marketing-materials` },
          {
            title: "Offers",
            url: `${D}/promotions`,
            activePrefixes: [`${D}/promotions/new`],
          },
          {
            title: "Offer Performance",
            url: `${D}/promotions/performance`,
          },
        ],
      },
    ],
  },
  {
    label: "Inventory Management",
    items: [
      {
        title: "Catalog Requests",
        url: `${D}/product-catalog/requests`,
        icon: ClipboardListIcon,
      },
      { title: "My Store", url: `${D}/stores`, icon: StoreIcon },
      { title: "Stock Overview", url: `${D}/stock`, icon: BoxesIcon },
      {
        title: "Conversions",
        url: `${D}/stock/conversions`,
        icon: ArrowRightLeftIcon,
      },
      {
        title: "Stock Adjustment",
        url: `${D}/stock-adjustment`,
        icon: ArrowRightLeftIcon,
      },
      {
        title: "Setup",
        url: `${D}/products/brands`,
        icon: SettingsIcon,
        items: [
          { title: "Brands", url: `${D}/products/brands` },
          {
            title: "Variant Attributes",
            url: `${D}/products/variant-attributes`,
          },
        ],
      },
    ],
  },
  {
    // Sales and Returns moved up to Sales Management (client 2026-12-23).
    // POS opens from the Daybook's Quick Entry (client 2026-12-21).
    label: "Sales",
    items: [{ title: "EMI Management", url: `${D}/emi`, icon: ReceiptIcon }],
  },
  {
    label: "Finance & Accounts",
    items: [
      {
        title: "Financial Overview (KPI)",
        url: `${D}/finance`,
        icon: BarChart3Icon,
      },
      { title: "Income", url: `${D}/finance/income`, icon: TrendingUpIcon },
      {
        title: "Expenses",
        url: `${D}/finance/expenses`,
        icon: TrendingDownIcon,
      },
      {
        title: "Receivable",
        url: `${D}/finance/receivable`,
        icon: DollarSignIcon,
      },
      { title: "Payable", url: `${D}/finance/payable`, icon: WalletIcon },
      {
        title: "Transactions",
        url: `${D}/finance/transactions`,
        icon: ReceiptIcon,
      },
      {
        title: "Accounts",
        url: `${D}/payment-accounts`,
        icon: CreditCardIcon,
      },
      { title: "Ledger", url: `${D}/finance/ledger`, icon: FileTextIcon },
      {
        title: "Cash Collection",
        url: `${D}/finance/cash-collection`,
        icon: DollarSignIcon,
      },
      {
        title: "Profit & Loss (Simple)",
        url: `${D}/finance/profit-loss`,
        icon: BarChart3Icon,
      },
      {
        title: "Balance Sheet",
        url: `${D}/finance/balance-sheet`,
        icon: FileTextIcon,
      },
      {
        title: "Categories",
        url: `${D}/finance/categories`,
        icon: TagIcon,
      },
      {
        title: "Ledger / Trial Balance (Hidden / Advanced)",
        url: `${D}/finance/trial-balance`,
        icon: FileTextIcon,
      },
    ],
  },
  {
    label: "Contacts & Locations",
    items: [{ title: "Payees", url: `${D}/payees`, icon: UsersIcon }],
  },
  {
    label: "E-Commerce & Fulfillment",
    items: [
      { title: "Product Sync", url: `${D}/product-sync`, icon: PackageIcon },
      {
        title: "Open Orders",
        url: `${D}/open-orders`,
        icon: PackageIcon,
      },
    ],
  },
  {
    label: "Team Management",
    items: [
      { title: "Delivery Team", url: `${D}/delivery-team`, icon: TruckIcon },
      {
        title: "Delivery Assignment",
        url: `${D}/delivery-team/assignments`,
        icon: ClipboardListIcon,
      },
    ],
  },
  {
    label: "Marketing",
    items: [
      {
        title: "SMS Marketing",
        url: `${D}/sms-marketing`,
        icon: SmartphoneIcon,
      },
      {
        title: "Marketing Materials",
        url: `${D}/marketing-materials`,
        icon: PackageIcon,
      },
    ],
  },
  {
    label: "Reports",
    hideLabel: true,
    items: [
      {
        activePrefixes: [`${D}/reports`],
        defaultOpen: true,
        title: "Reports",
        url: `${D}/reports`,
        icon: FileTextIcon,
        items: [
          {
            title: "Sales Report",
            url: `${D}/reports/sales`,
            icon: FileTextIcon,
          },
          {
            title: "Purchase Report",
            url: `${D}/reports/purchase`,
            icon: FileTextIcon,
          },
          {
            title: "ACCOUNTS PAYABLE Report",
            url: `${D}/reports/accounts-payable`,
            icon: FileTextIcon,
          },
          {
            title: "ACCOUNTS RECEIVABLE Report",
            url: `${D}/reports/accounts-receivable`,
            icon: FileTextIcon,
          },
          {
            title: "PROFIT & LOSS Report",
            url: `${D}/reports/profit-loss`,
            icon: FileTextIcon,
          },
        ],
      },
    ],
  },
  {
    label: "Support",
    items: [
      { title: "Support Center", url: `${D}/support`, icon: HeadphonesIcon },
      {
        title: "Item Requests",
        url: `${D}/support/item-requests`,
        icon: ClipboardListIcon,
      },
    ],
  },
  {
    label: "Referral",
    items: [{ title: "Refer & Earn", url: `${D}/referral`, icon: GiftIcon }],
  },
  {
    label: "Settings",
    items: [
      {
        title: "Settings",
        url: `${D}/settings`,
        icon: SettingsIcon,
        items: [
          { title: "General Settings", url: `${D}/settings` },
          {
            title: "Registration Profile",
            url: `${D}/settings/profile`,
          },
          {
            title: "User Management",
            url: `${D}/user-roles`,
          },
          {
            title: "Operational Controls",
            url: `${D}/user-roles#operational-controls`,
          },
        ],
      },
    ],
  },
];

function visibleShopNavGroups(permissions: ShopPermissionMap): NavGroup[] {
  return shopOwnerNavGroups.flatMap((group) => {
    const items = group.items.flatMap((item) => {
      const children = item.items?.filter((child) =>
        canPermissionMapAccessPath(permissions, child.url),
      );
      const mayOpen = canPermissionMapAccessPath(permissions, item.url);
      return mayOpen || children?.length ? [{ ...item, items: children }] : [];
    });
    return items.length ? [{ ...group, items }] : [];
  });
}

export function ShopOwnerSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const { data, isPending } = authClient.useSession();
  const access = useShopMyAccess();
  const groups = access.data
    ? visibleShopNavGroups(access.data.permissions)
    : [];

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader className="p-3">
        <SidebarBrand
          href="/dashboard"
          name={(data?.user as any)?.shopName || "My Shop"}
          logo={(data?.user as any)?.shopLogo || data?.user?.image}
        />
      </SidebarHeader>
      <SidebarContent className="mt-4 thin-scrollbar">
        <NavGrouped groups={groups} />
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
