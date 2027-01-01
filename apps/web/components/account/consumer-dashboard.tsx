"use client";

import {
  IconBrandFacebook,
  IconBrandInstagram,
  IconBrandWhatsapp,
} from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import {
  ArrowRight,
  Building2,
  ChevronRight,
  Loader2,
  MapPin,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  ButtonRow,
  type PanelButton,
  Section,
  whatsappNumber,
} from "@/components/features/suppliers/supplier-detail-view";
import { BuyerNotificationRow } from "@/components/layout/buyer-notification-row";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBuyerNotifications } from "@/hooks/use-buyer-notifications";
import {
  useMyAddresses,
  useMyOrders,
  useProfile,
} from "@/hooks/use-customer-api";
import { usePhotoUpload } from "@/hooks/use-photo-upload";
import { authClient } from "@/lib/auth-client";
import {
  getConsumerOrderPresentation,
  isTerminalConsumerPhase,
} from "@/lib/consumer-order-presentation";
import { fullAddressText } from "@/lib/profile-address";
import { socialLink } from "@/lib/social-link";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/utils/currency";
import { orpc } from "@/utils/orpc";

const PROFILE_HREF = "/account/profile";
const RECENT_ORDERS = 4;
const RECENT_NOTIFICATIONS = 3;

type Profile = NonNullable<
  NonNullable<ReturnType<typeof useProfile>["data"]>["profile"]
>;
type SavedAddress = NonNullable<
  ReturnType<typeof useMyAddresses>["data"]
>["addresses"][number];
type Order = NonNullable<
  ReturnType<typeof useMyOrders>["data"]
>["orders"][number];

/**
 * The consumer's dashboard, in the order of the client's CONSUMER document:
 * who they are, Network beside To-Let, Location, the contact buttons, Quick
 * Overview, Recent Orders and Notifications.
 */
export function ConsumerDashboard() {
  const ordersQuery = useMyOrders();
  const profileQuery = useProfile();
  const addressesQuery = useMyAddresses();
  const profile = profileQuery.data?.profile;
  const orders = ordersQuery.data?.orders;
  const addresses = addressesQuery.data?.addresses;

  if (!profile || !orders || !addresses) {
    if (
      profile === null ||
      [ordersQuery, profileQuery, addressesQuery].some((query) => query.isError)
    ) {
      return (
        <p
          role="alert"
          className="rounded-xl border bg-card p-4 text-sm text-destructive"
        >
          Your dashboard could not be loaded. Refresh the page to try again.
        </p>
      );
    }
    return (
      <div className="space-y-4" role="status" aria-label="Loading dashboard">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Dashboard</h1>
      <Identity profile={profile} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <Network />
        <ToLetLink />
      </div>
      <Location
        address={addresses.find((row) => row.isDefault) ?? addresses[0]}
      />
      <ContactButtons profile={profile} />
      <QuickOverview orders={orders} />
      <RecentOrders orders={orders} />
      <Notifications />
    </div>
  );
}

function Identity({ profile }: { profile: Profile }) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const { saving, inputProps } = usePhotoUpload({
    folder: "profile-photos",
    savedMessage: "Logo updated",
    onSave: async (image) => {
      // Through the session, so the header shows the new picture as well.
      const { error } = await authClient.updateUser({ image });
      if (error) throw new Error(error.message);
      await queryClient.invalidateQueries({
        queryKey: orpc.customer.getProfile.key(),
      });
    },
  });
  const name = profile.ownerName || profile.name;

  return (
    <section
      aria-label="My details"
      className="grid grid-cols-[auto_minmax(0,1fr)] divide-x rounded-xl border bg-card shadow-sm sm:grid-cols-[14rem_minmax(0,1fr)]"
    >
      <div className="flex flex-col items-center justify-between gap-3 p-4 sm:p-5">
        <Avatar className="size-20 rounded-xl after:rounded-xl sm:size-24">
          <AvatarImage
            src={profile.image ?? undefined}
            alt=""
            className="rounded-xl object-cover"
          />
          <AvatarFallback className="rounded-xl bg-primary text-3xl font-semibold text-primary-foreground">
            {name.trim().charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={saving}
          onClick={() => inputRef.current?.click()}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          Change Logo
        </Button>
        <input ref={inputRef} {...inputProps} />
      </div>
      <div className="flex min-w-0 flex-col items-start justify-between gap-3 p-4 sm:p-5">
        <div className="w-full min-w-0 space-y-1 text-sm tabular-nums">
          <p className="text-muted-foreground">{profile.consumerNumber}</p>
          <h2 className="truncate text-lg font-semibold">{name}</h2>
          <p>
            <span className="text-muted-foreground">Phone: </span>
            {profile.phoneNumber ?? "Not added"}
          </p>
          <p className="text-muted-foreground">
            {format(new Date(profile.joinedAt), "dd-MMM-yyyy")}
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href={PROFILE_HREF}>Edit Profile</Link>
        </Button>
      </div>
    </section>
  );
}

/** Only the client's drawing for now: invites are not built for consumers. */
function Network() {
  return (
    <Section title="Network">
      <dl className="space-y-2 px-4 pt-3 text-xs sm:px-5 sm:text-sm">
        {[
          "Referral Code",
          "Total Invites",
          "Successful Invites",
          "Earned Points",
        ].map((label) => (
          <div key={label} className="flex justify-between gap-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>—</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
        <Button type="button" size="sm" variant="outline" disabled>
          Edit Link
        </Button>
        <span className="text-xs text-muted-foreground">Coming soon</span>
      </div>
    </Section>
  );
}

function ToLetLink() {
  return (
    <Link
      href="/to-let"
      className="flex flex-col items-center justify-center gap-3 rounded-xl border bg-card p-4 text-center shadow-sm transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-primary"
    >
      <span className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <Building2 className="size-6" aria-hidden="true" />
      </span>
      <span className="flex items-center gap-1 text-sm font-semibold">
        To-Let / Property
        <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
      </span>
    </Link>
  );
}

function Location({ address }: { address: SavedAddress | undefined }) {
  const text = address ? fullAddressText(address) : null;
  const place =
    address?.lat && address.lng ? `${address.lat},${address.lng}` : text;
  return (
    <Section title="Location">
      <div className="space-y-3 p-4 sm:p-5">
        <p className="text-sm">
          <span className="text-muted-foreground">Address: </span>
          {text ?? "No address saved"}
        </p>
        <Button asChild size="sm" variant="outline">
          {place ? (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`}
              target="_blank"
              rel="noreferrer"
            >
              <MapPin className="size-4" aria-hidden="true" />
              Open In Map
            </a>
          ) : (
            <Link href={PROFILE_HREF}>Add address</Link>
          )}
        </Button>
      </div>
    </Section>
  );
}

/** The consumer's own number and pages; a missing one is added in the profile. */
function ContactButtons({ profile }: { profile: Profile }) {
  const buttons = [
    {
      name: "WhatsApp",
      Icon: IconBrandWhatsapp,
      href: profile.whatsapp
        ? `https://wa.me/${whatsappNumber(profile.whatsapp)}`
        : null,
    },
    {
      name: "Instagram",
      Icon: IconBrandInstagram,
      href: socialLink("instagram", profile.instagram),
    },
    {
      name: "Facebook",
      Icon: IconBrandFacebook,
      href: socialLink("facebook", profile.facebook),
    },
  ].map(
    ({ name, Icon, href }): PanelButton => ({
      label: href ? name : `Add ${name}`,
      icon: <Icon aria-hidden="true" />,
      href: href ?? PROFILE_HREF,
      external: Boolean(href),
    }),
  );
  return (
    <section
      aria-label="Contact"
      className="rounded-xl border bg-card shadow-sm"
    >
      <ButtonRow buttons={buttons} />
    </section>
  );
}

function QuickOverview({ orders }: { orders: Order[] }) {
  const count = (has: (phase: string) => boolean) =>
    orders.filter((order) => has(order.journey.phase)).length;
  const boxes = [
    { label: "Total Orders", value: orders.length },
    {
      label: "Active",
      value: count((phase) => !isTerminalConsumerPhase(phase)),
      className: "text-primary",
    },
    {
      label: "Delivered",
      value: count((phase) => phase === "delivered"),
      className: "text-emerald-700",
    },
    {
      label: "Cancelled",
      value: count((phase) => phase === "cancelled"),
      className: "text-destructive",
    },
  ];
  return (
    <Section title="Quick Overview">
      <dl className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-5">
        {boxes.map(({ label, value, className }) => (
          <div key={label} className="rounded-lg border p-3 text-center">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd
              className={cn(
                "mt-1 text-2xl font-semibold tabular-nums",
                className,
              )}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function RecentOrders({ orders }: { orders: Order[] }) {
  const recent = orders.slice(0, RECENT_ORDERS);
  const active = orders.filter(
    (order) => !isTerminalConsumerPhase(order.journey.phase),
  ).length;
  return (
    <Section
      title="Recent Orders"
      aside={
        <Link
          href="/account/orders"
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          View all orders
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      }
    >
      <p className="border-b px-4 py-2 text-xs text-muted-foreground sm:px-5">
        <span className="tabular-nums">{active}</span> active ·{" "}
        <span className="tabular-nums">{orders.length}</span> total
      </p>
      {recent.length === 0 ? (
        <p className="p-8 text-center text-sm text-muted-foreground">
          You have not ordered anything yet.
        </p>
      ) : (
        <div className="divide-y">
          {recent.map((order) => (
            <RecentOrderRow key={order.id} order={order} />
          ))}
        </div>
      )}
    </Section>
  );
}

function RecentOrderRow({ order }: { order: Order }) {
  const status = getConsumerOrderPresentation(order, order.journey);
  return (
    <Link
      href={`/account/orders/${order.orderNumber}`}
      className="group grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-4 outline-none transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:px-5"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-mono text-sm font-semibold tabular-nums">
            {order.orderNumber}
          </p>
          <Badge
            variant="outline"
            className={cn("rounded-md text-xs", status.badgeClassName)}
          >
            {status.label}
          </Badge>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {order.items.length} {order.items.length === 1 ? "item" : "items"} ·{" "}
          {formatDistanceToNow(new Date(order.createdAt), { addSuffix: true })}
        </p>
      </div>
      <p className="text-right text-sm font-semibold tabular-nums">
        {formatPrice(Number(order.total))}
      </p>
      <ArrowRight
        className="hidden size-4 text-muted-foreground group-hover:text-primary sm:block"
        aria-hidden="true"
      />
    </Link>
  );
}

function Notifications() {
  const { query } = useBuyerNotifications();
  const [showAll, setShowAll] = useState(false);
  const items = query.data?.items ?? [];
  const shown = showAll ? items : items.slice(0, RECENT_NOTIFICATIONS);
  return (
    <Section title="Notifications">
      {items.length > 0 ? (
        <ul className="divide-y">
          {shown.map((item) => (
            <BuyerNotificationRow key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <p className="p-8 text-center text-sm text-muted-foreground">
          {query.isPending
            ? "Loading…"
            : query.isError
              ? "Could not load notifications."
              : "No notifications yet."}
        </p>
      )}
      {items.length > shown.length ? (
        <div className="border-t p-3 text-center">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowAll(true)}
          >
            View All Notifications
          </Button>
        </div>
      ) : null}
    </Section>
  );
}
