import { BellIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { shortWhen } from "@/components/dashboard/daybook/daybook-notifications";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** The bell with its count, and the list it opens. */
export function NotificationPopover({
  children,
  onOpenChange,
  open,
  unread,
}: {
  children: ReactNode;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  unread: number;
}) {
  return (
    <Popover onOpenChange={onOpenChange} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-label={
            unread > 0 ? `Notifications, ${unread} new` : "Notifications"
          }
          className="relative"
          size="icon"
          variant="ghost"
        >
          <BellIcon className="size-5" />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 font-medium text-[10px] text-white tabular-nums">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 p-0"
      >
        <p className="border-b px-4 py-2.5 font-semibold text-sm">
          Notifications
        </p>
        <div className="max-h-[min(26rem,60vh)] overflow-y-auto">
          {children}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Shown in place of the list while there is nothing to show. */
export function NotificationMessage({ children }: { children: ReactNode }) {
  return (
    <p className="px-4 py-6 text-center text-muted-foreground text-sm">
      {children}
    </p>
  );
}

/** One line of the list, for inside a `<ul className="divide-y">`. */
export function NotificationRow({
  amount,
  at,
  href,
  icon: Icon,
  iconClassName,
  isNew,
  onOpen,
  title,
}: {
  amount?: string | null;
  at: Date | string;
  href: string;
  icon: LucideIcon;
  iconClassName: string;
  isNew: boolean;
  onOpen?: () => void;
  title: string;
}) {
  return (
    <li>
      <Link
        className="flex items-start gap-3 px-4 py-3 text-sm hover:bg-muted/50"
        href={href}
        onClick={onOpen}
      >
        <Icon className={cn("mt-0.5 size-4 shrink-0", iconClassName)} />
        <span className="min-w-0 flex-1">
          <span className={cn("block", isNew && "font-medium")}>
            {keepNumbersWhole(title)}
          </span>
          {amount ? (
            <span className="text-muted-foreground tabular-nums">{amount}</span>
          ) : null}
        </span>
        <span className="shrink-0 whitespace-nowrap text-muted-foreground text-xs leading-5">
          {shortWhen(at)}
        </span>
      </Link>
    </li>
  );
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
