import type { LucideIcon } from "lucide-react";
import {
  Bell,
  Building2,
  CalendarCheck,
  CircleHelp,
  FileQuestion,
  FileText,
  Headphones,
  Home,
  Lock,
  MapPin,
  Megaphone,
  Package,
  ReceiptText,
  ShoppingCart,
  Store,
  Truck,
  User,
} from "lucide-react";

export type AccountAudience = "consumer" | "shop";

export const TO_LET_ALERTS_HREF = "/account/to-let/alerts";

export type AccountNavigationItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
  /** Pages with another address that belong to the item too. */
  also?: string;
  quick?: boolean;
};

export type AccountNavigationSection = {
  id:
    | "account"
    | "orders"
    | "saved"
    | "activity"
    | "to-let"
    | "seller"
    | "support"
    | "help";
  label: string;
  items: AccountNavigationItem[];
};

const shopSections: AccountNavigationSection[] = [
  {
    id: "account",
    label: "Manage My Account",
    items: [
      {
        label: "Overview",
        href: "/account",
        icon: Home,
        exact: true,
        quick: true,
      },
      { label: "Business Profile", href: "/account/profile", icon: User },
      {
        label: "Address Book",
        href: "/account/addresses",
        icon: MapPin,
        quick: true,
      },
      { label: "Security", href: "/account/security", icon: Lock },
    ],
  },
  {
    id: "orders",
    label: "My Orders",
    items: [
      {
        label: "All Orders",
        href: "/account/orders",
        icon: Package,
        quick: true,
      },
      { label: "Open Orders", href: "/account/open-orders", icon: ReceiptText },
    ],
  },
  {
    id: "activity",
    label: "My Activity",
    items: [
      {
        label: "Estimates",
        href: "/account/estimates",
        icon: FileText,
        quick: true,
      },
      {
        label: "Requested Items",
        href: "/account/requests",
        icon: FileQuestion,
      },
    ],
  },
  {
    id: "help",
    label: "Help",
    items: [
      { label: "Customer Support", href: "/account/support", icon: Headphones },
    ],
  },
];

/**
 * The consumer account menu. Pages that do not exist yet are left out:
 * Review, Reward Wallet, Notifications, and Emergency. My Cart is the
 * saved-items list. The profile also holds the addresses and the password.
 */
const consumerSections: AccountNavigationSection[] = [
  {
    id: "account",
    label: "My Account",
    items: [
      {
        label: "Dashboard",
        href: "/account",
        icon: Home,
        exact: true,
        quick: true,
      },
      {
        label: "My Profile",
        href: "/account/profile",
        icon: User,
        quick: true,
      },
    ],
  },
  {
    id: "orders",
    label: "My Orders",
    items: [
      {
        label: "Orders List",
        href: "/account/orders",
        icon: Package,
        quick: true,
      },
      { label: "Open Order", href: "/account/open-orders", icon: ReceiptText },
    ],
  },
  {
    id: "saved",
    label: "Saved Items",
    items: [
      {
        label: "My Cart",
        href: "/account/saved",
        icon: ShoppingCart,
      },
      {
        label: "Followed Stores",
        href: "/account/followed-stores",
        icon: Store,
      },
    ],
  },
  {
    id: "to-let",
    label: "To-Let",
    items: [
      { label: "My Alert", href: TO_LET_ALERTS_HREF, icon: Bell },
      {
        label: "My Bookings",
        href: "/account/to-let",
        icon: CalendarCheck,
        exact: true,
        also: "/account/to-let/bookings",
      },
    ],
  },
  {
    id: "seller",
    label: "Seller on Bikalpo",
    items: [
      { label: "Seller Registration", href: "/b2b/register", icon: Store },
    ],
  },
  {
    id: "support",
    label: "Support",
    items: [
      { label: "Support Ticket", href: "/account/support", icon: Headphones },
      { label: "Track Order", href: "/account/track", icon: Truck },
      { label: "Help", href: "/help-center", icon: CircleHelp },
    ],
  },
];

export function getAccountNavigation(
  audience: AccountAudience,
): AccountNavigationSection[] {
  return audience === "consumer" ? consumerSections : shopSections;
}

export function getQuickAccountLinks(audience: AccountAudience) {
  return getAccountNavigation(audience)
    .flatMap((section) => section.items)
    .filter((item) => item.quick)
    .slice(0, 3);
}

export function createPropertyNavigationItems(input: {
  href: string;
  label: string;
  hasPropertyAccount: boolean;
}): AccountNavigationItem[] {
  return [
    { label: input.label, href: input.href, icon: Building2 },
    ...(input.hasPropertyAccount
      ? [{ label: "My Posts", href: "/account/to-let/posts", icon: Megaphone }]
      : []),
  ];
}
