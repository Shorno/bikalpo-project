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
import Link from "next/link";
import {
  type DashboardPortal,
  type NotificationItem,
  notificationHref,
  shortWhen,
  taka,
} from "@/components/dashboard/daybook/daybook-notifications";
import { cn } from "@/lib/utils";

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

/** "ORD-261222-00001" must not break at its hyphens. */
const keepNumbersWhole = (title: string) =>
  title.split(/([A-Z]{2,}-[\d-]+)/).map((part, index) =>
    index % 2 === 1 ? (
      <span className="whitespace-nowrap" key={part}>
        {part}
      </span>
    ) : (
      part
    ),
  );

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
          <li key={item.key}>
            <Link
              className="flex items-start gap-3 px-4 py-3 text-sm hover:bg-muted/50"
              href={notificationHref(item, portal)}
              onClick={onOpen}
            >
              <event.icon
                className={cn("mt-0.5 size-4 shrink-0", event.className)}
              />
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block",
                    seenAt !== undefined &&
                      new Date(item.at).getTime() > seenAt &&
                      "font-medium",
                  )}
                >
                  {keepNumbersWhole(item.title)}
                </span>
                {item.amount !== null && (
                  <span className="text-muted-foreground tabular-nums">
                    {taka(item.amount)}
                  </span>
                )}
              </span>
              <span className="shrink-0 whitespace-nowrap text-muted-foreground text-xs leading-5">
                {shortWhen(item.at)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
