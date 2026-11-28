"use client";

import type { ShopPermissionMap } from "@bikalpo-project/auth/shop-permissions";
import { canPermissionMapAccessPath } from "@bikalpo-project/auth/shop-permissions";
import {
  AlertTriangleIcon,
  ArrowRightLeftIcon,
  BarChart3Icon,
  BookOpenIcon,
  BoxesIcon,
  ClipboardListIcon,
  CreditCardIcon,
  DollarSignIcon,
  FileTextIcon,
  GiftIcon,
  HeadphonesIcon,
  LayoutDashboardIcon,
  MegaphoneIcon,
  PackageIcon,
  PackageSearchIcon,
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
  Warehouse as WarehouseIcon,
} from "lucide-react";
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
import { useShopMyAccess } from "@/hooks/use-shop-staff-api";
import { authClient } from "@/lib/auth-client";

const D = "/dashboard";

const shopOwnerNavGroups: NavGroup[] = [
  {
    label: "Overview",
    items: [{ title: "Dashboard", url: D, icon: LayoutDashboardIcon }],
  },
  {
    label: "Inventory Management",
    items: [
      { title: "Products", url: `${D}/products`, icon: BoxesIcon },
      {
        title: "Product Catalog",
        url: `${D}/product-catalog`,
        icon: BookOpenIcon,
      },
      {
        title: "Catalog Requests",
        url: `${D}/product-catalog/requests`,
        icon: ClipboardListIcon,
      },
      { title: "My Store", url: `${D}/stores`, icon: StoreIcon },
    ],
  },
  {
    label: "Supply & Purchasing",
    items: [
      {
        title: "Stock Control",
        url: `${D}/stock`,
        icon: BoxesIcon,
        items: [
          { title: "Stock Overview", url: `${D}/stock` },
          { title: "Stock (Real-time)", url: `${D}/stock/live` },
          { title: "Expired Products", url: `${D}/stock/expired` },
          { title: "Batch", url: `${D}/stock/batch` },
          { title: "Empty Pack", url: `${D}/stock/empty-pack` },
          { title: "Conversions", url: `${D}/stock/conversions` },
        ],
      },
      { title: "Add Stock", url: `${D}/stock/add`, icon: PlusCircleIcon },
      {
        title: "Stock Adjustment",
        url: `${D}/stock-adjustment`,
        icon: ArrowRightLeftIcon,
      },
      { title: "Damage", url: `${D}/damage`, icon: AlertTriangleIcon },
      {
        title: "Setup",
        url: `${D}/pricing`,
        icon: SettingsIcon,
        items: [
          { title: "Price", url: `${D}/pricing` },
          { title: "Brands", url: `${D}/products/brands` },
          {
            title: "Variant Attributes",
            url: `${D}/products/variant-attributes`,
          },
        ],
      },
      { title: "Warehouses", url: `${D}/warehouses`, icon: WarehouseIcon },
      {
        title: "Purchase Management",
        url: `${D}/orders`,
        icon: ShoppingCartIcon,
        items: [
          { title: "Purchase Orders", url: `${D}/orders` },
          { title: "Order Tracking", url: `${D}/orders/tracking` },
          { title: "Purchase History", url: `${D}/orders/history` },
        ],
      },
      { title: "Suppliers", url: `${D}/suppliers`, icon: UsersIcon },
    ],
  },
  {
    label: "Sales",
    items: [
      { title: "Point of Sale", url: `${D}/pos`, icon: ReceiptIcon },
      { title: "Sales", url: `${D}/sales`, icon: ShoppingCartIcon },
      { title: "Daybook", url: `${D}/daybook`, icon: BookOpenIcon },
      { title: "EMI Management", url: `${D}/emi`, icon: ReceiptIcon },
    ],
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
    items: [
      { title: "Customers", url: `${D}/customers`, icon: UsersIcon },
      { title: "Suppliers", url: `${D}/suppliers`, icon: UsersIcon },
      { title: "Payees", url: `${D}/payees`, icon: UsersIcon },
    ],
  },
  {
    label: "Network",
    items: [
      {
        title: "Connected Suppliers",
        url: `${D}/connected-suppliers`,
        icon: UsersIcon,
      },
    ],
  },
  {
    label: "E-Commerce & Fulfillment",
    items: [
      { title: "Product Sync", url: `${D}/product-sync`, icon: PackageIcon },
      {
        title: "Order Management",
        url: `${D}/incoming-orders`,
        icon: ShoppingCartIcon,
      },
      {
        title: "Open Orders",
        url: `${D}/open-orders`,
        icon: PackageIcon,
      },
      {
        title: "Dispatch Orders",
        url: `${D}/dispatch-orders`,
        icon: TruckIcon,
      },
      {
        title: "Delivery Management",
        url: `${D}/delivery-management`,
        icon: PackageSearchIcon,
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
      { title: "Promotions", url: `${D}/promotions`, icon: MegaphoneIcon },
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
