import {
  BanknoteIcon,
  CircleXIcon,
  FileTextIcon,
  type LucideIcon,
  ReceiptTextIcon,
  ShoppingBagIcon,
  TruckIcon,
  Undo2Icon,
} from "lucide-react";
import {
  type DashboardPortal,
  type NotificationItem,
  notificationHref,
  taka,
} from "@/components/dashboard/daybook/daybook-notifications";
import { NotificationRow } from "@/components/shared/notification-popover";

/** What happened, read from the notification's key. */
function eventIcon(key: string): { className: string; icon: LucideIcon } {
  if (key.endsWith(":cancelled")) {
    return { className: "text-destructive", icon: CircleXIcon };
  }
  switch (key.split(":")[0]) {
    case "order":
      return { className: "text-primary", icon: ShoppingBagIcon };
    case "payment":
      return { className: "text-emerald-700", icon: BanknoteIcon };
    case "return":
      return { className: "text-amber-700", icon: Undo2Icon };
    case "delivery":
      return { className: "text-foreground", icon: TruckIcon };
    case "estimate":
      return { className: "text-foreground", icon: FileTextIcon };
    default:
      return { className: "text-foreground", icon: ReceiptTextIcon };
  }
}

export function NotificationList({
  items,
  onOpen,
  portal,
  seenAt,
}: {
  items: NotificationItem[];
  onOpen?: () => void;
  portal: DashboardPortal;
  /** Items after this moment read as new. */
  seenAt?: number;
}) {
  return (
    <ul className="divide-y">
      {items.map((item) => {
        const event = eventIcon(item.key);
        return (
          <NotificationRow
            amount={item.amount === null ? null : taka(item.amount)}
            at={item.at}
            href={notificationHref(item, portal)}
            icon={event.icon}
            iconClassName={event.className}
            isNew={
              seenAt !== undefined && new Date(item.at).getTime() > seenAt
            }
            key={item.key}
            onOpen={onOpen}
            title={item.title}
          />
        );
      })}
    </ul>
  );
}
