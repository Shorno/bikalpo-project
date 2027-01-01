"use client";

import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { PasswordResetOtpDialog } from "@/components/account/password-reset-otp-dialog";
import { PropertyLocationFields } from "@/components/features/to-let/property/property-location-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  useMyAddresses,
  useProfile,
  useSaveMyProfile,
} from "@/hooks/use-customer-api";
import { authClient } from "@/lib/auth-client";
import {
  type AddressDraft,
  type AddressErrors,
  addressAtPin,
  addressDraft,
  addressErrors,
  isSameAddress,
  type ProfileAddressSlot,
  pinAddressText,
} from "@/lib/profile-address";
import { socialLink } from "@/lib/social-link";
import {
  isPhoneAuthEmail,
  normalizeBangladeshPhoneNumber,
} from "@bikalpo-project/auth/phone-identity";

const AddressPicker = dynamic(
  () =>
    import("@/components/shared/address-picker").then(
      (module) => module.AddressPicker,
    ),
  { ssr: false, loading: () => <Skeleton className="h-72 w-full" /> },
);

const TABS: Array<{ slot: ProfileAddressSlot; label: string }> = [
  { slot: "home", label: "Home Address" },
  { slot: "delivery", label: "Delivery Address" },
];

type Profile = NonNullable<
  NonNullable<ReturnType<typeof useProfile>["data"]>["profile"]
>;
type SavedAddress = NonNullable<
  ReturnType<typeof useMyAddresses>["data"]
>["addresses"][number];
type Details = {
  ownerName: string;
  phoneNumber: string;
  whatsapp: string;
  facebook: string;
  instagram: string;
};

/**
 * The consumer's profile on one page: a Home tab with their details and home
 * address, a Delivery tab with only an address and its map, and the password
 * (client 2026-12-27, user 2027-01-01).
 */
export function ConsumerProfileClient() {
  const profileQuery = useProfile();
  const addressesQuery = useMyAddresses();
  const [tab, setTab] = useState<ProfileAddressSlot>("home");
  // A new number starts the form again from what is saved.
  const [version, setVersion] = useState(0);
  const profile = profileQuery.data?.profile;
  const addresses = addressesQuery.data?.addresses;
  const loaded = Boolean(profile && addresses);

  // An old Security link lands here before the password section is drawn.
  useEffect(() => {
    if (loaded && window.location.hash === "#password") {
      document.getElementById("password")?.scrollIntoView();
    }
  }, [loaded]);

  if (!profile || !addresses) {
    if (profileQuery.isError || addressesQuery.isError || profile === null) {
      return (
        <p
          role="alert"
          className="rounded-lg border bg-card p-4 text-sm text-destructive"
        >
          Your profile could not be loaded. Refresh the page to try again.
        </p>
      );
    }
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">My Profile</h1>
      <ProfileForm
        key={version}
        profile={profile}
        addresses={addresses}
        tab={tab}
        onTab={setTab}
        onReset={() => setVersion((current) => current + 1)}
      />
      <PasswordSection
        changedAt={profile.passwordChangedAt}
        onChanged={() => void profileQuery.refetch()}
      />
    </div>
  );
}

function ProfileForm({
  profile,
  addresses,
  tab,
  onTab,
  onReset,
}: {
  profile: Profile;
  addresses: SavedAddress[];
  tab: ProfileAddressSlot;
  onTab: (tab: ProfileAddressSlot) => void;
  onReset: () => void;
}) {
  const save = useSaveMyProfile();
  const formRef = useRef<HTMLFormElement>(null);
  const savedOf = (slot: ProfileAddressSlot) =>
    addresses.find((row) => row.slot === slot) ?? null;
  const [start] = useState(() => ({
    home: addressDraft(savedOf("home")),
    delivery: addressDraft(savedOf("delivery")),
    defaultSlot: addresses.find((row) => row.isDefault)?.slot ?? null,
  }));
  const [details, setDetails] = useState<Details>({
    ownerName: profile.ownerName ?? "",
    phoneNumber: profile.phoneNumber ?? "",
    whatsapp: profile.whatsapp ?? "",
    facebook: profile.facebook ?? "",
    instagram: profile.instagram ?? "",
  });
  const [drafts, setDrafts] = useState({
    home: start.home,
    delivery: start.delivery,
  });
  const [defaultSlot, setDefaultSlot] = useState(start.defaultSlot);
  const [showErrors, setShowErrors] = useState(false);
  // The pin fills the address until the buyer types their own. A saved
  // address counts as the last pin text, so a new place replaces it.
  const pinned = useRef<Partial<Record<ProfileAddressSlot, string>>>({
    home: start.home.address.trim(),
    delivery: start.delivery.address.trim(),
  });

  const draft = drafts[tab];
  const change = (
    slot: ProfileAddressSlot,
    next: (current: AddressDraft) => AddressDraft,
  ) => setDrafts((current) => ({ ...current, [slot]: next(current[slot]) }));

  const isEdited = (slot: ProfileAddressSlot) =>
    !isSameAddress(drafts[slot], start[slot]);
  const becomesDefault = (slot: ProfileAddressSlot) =>
    defaultSlot === slot && start.defaultSlot !== slot;
  /** An address nobody touched is neither checked nor saved. */
  const problemsOf = (slot: ProfileAddressSlot): AddressErrors =>
    isEdited(slot) || (becomesDefault(slot) && !savedOf(slot))
      ? addressErrors(drafts[slot])
      : {};
  const detailErrors = {
    ownerName: details.ownerName.trim() ? undefined : "Enter your full name",
    phoneNumber: normalizeBangladeshPhoneNumber(details.phoneNumber)
      ? undefined
      : "Enter a valid phone number",
    whatsapp: /^\+?[\d\s()-]{10,20}$/.test(details.whatsapp.trim())
      ? undefined
      : "Enter a valid WhatsApp number",
    facebook:
      !details.facebook.trim() || socialLink("facebook", details.facebook)
        ? undefined
        : "Enter your Facebook link or user name",
    instagram:
      !details.instagram.trim() || socialLink("instagram", details.instagram)
        ? undefined
        : "Enter your Instagram link or user name",
  };
  const errors = showErrors ? problemsOf(tab) : {};
  const shownDetailErrors: Partial<typeof detailErrors> = showErrors
    ? detailErrors
    : {};

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const badTabs = TABS.filter(
      ({ slot }) =>
        Object.keys(problemsOf(slot)).length > 0 ||
        // The details are on the Home tab only.
        (slot === "home" && Object.values(detailErrors).some(Boolean)),
    ).map(({ slot }) => slot);
    if (badTabs.length > 0) {
      setShowErrors(true);
      const [other] = badTabs;
      if (other && !badTabs.includes(tab)) onTab(other);
      window.setTimeout(() => {
        const field = formRef.current?.querySelector<HTMLElement>(
          "[aria-invalid=true]",
        );
        field?.focus({ preventScroll: true });
        field?.scrollIntoView({ block: "center" });
      });
      return;
    }
    try {
      await save.mutateAsync({
        ownerName: details.ownerName.trim(),
        phoneNumber: details.phoneNumber.trim(),
        whatsapp: details.whatsapp.trim(),
        facebook: socialLink("facebook", details.facebook) ?? "",
        instagram: socialLink("instagram", details.instagram) ?? "",
        addresses: TABS.filter(
          ({ slot }) => isEdited(slot) || becomesDefault(slot),
        ).map(({ slot }) => ({
          slot,
          ...drafts[slot],
          isDefault: defaultSlot === slot,
        })),
      });
      onReset();
    } catch {
      // The hook already says what went wrong; the form keeps the entries.
    }
  };

  const hasRealEmail = !isPhoneAuthEmail(profile.email);
  const setDetail = (field: keyof Details, value: string) =>
    setDetails((current) => ({ ...current, [field]: value }));

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      className="rounded-lg border bg-card p-4 sm:p-6"
    >
      <Tabs
        value={tab}
        onValueChange={(value) => onTab(value as ProfileAddressSlot)}
      >
        <TabsList className="grid w-full grid-cols-2 group-data-horizontal/tabs:h-11 sm:max-w-md">
          {TABS.map(({ slot, label }) => (
            <TabsTrigger key={slot} value={slot}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value={tab} className="mt-4 space-y-6">
          {tab === "home" ? (
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 text-sm font-semibold">
                Your details
              </legend>
              <TextField
                id="profile-name"
                label="Full name *"
                autoComplete="name"
                value={details.ownerName}
                error={shownDetailErrors.ownerName}
                onChange={(value) => setDetail("ownerName", value)}
              />
              <TextField
                id="profile-phone"
                label="Phone number *"
                type="tel"
                autoComplete="tel"
                value={details.phoneNumber}
                error={shownDetailErrors.phoneNumber}
                onChange={(value) => setDetail("phoneNumber", value)}
              />
              <TextField
                id="profile-email"
                label="Email"
                type="email"
                value={hasRealEmail ? profile.email : ""}
                placeholder="Not added"
                hint="Email cannot be changed"
                disabled
              />
              <TextField
                id="profile-whatsapp"
                label="WhatsApp *"
                type="tel"
                value={details.whatsapp}
                error={shownDetailErrors.whatsapp}
                onChange={(value) => setDetail("whatsapp", value)}
              />
              <TextField
                id="profile-facebook"
                label="Facebook"
                placeholder="Link or user name"
                value={details.facebook}
                error={shownDetailErrors.facebook}
                onChange={(value) => setDetail("facebook", value)}
              />
              <TextField
                id="profile-instagram"
                label="Instagram"
                placeholder="Link or user name"
                value={details.instagram}
                error={shownDetailErrors.instagram}
                onChange={(value) => setDetail("instagram", value)}
              />
            </fieldset>
          ) : null}

          <fieldset className="space-y-4">
            <legend className="mb-3 text-sm font-semibold">Address</legend>
            <PropertyLocationFields
              key={tab}
              division={draft.division}
              district={draft.district}
              upazila={draft.upazila}
              area={draft.area}
              errors={errors}
              onChange={(field, value) =>
                change(tab, (current) =>
                  current[field] === value
                    ? current
                    : { ...current, [field]: value, postalCode: "" },
                )
              }
            />
            <div className="space-y-1.5">
              <Label htmlFor="profile-address">Full address *</Label>
              <Textarea
                id="profile-address"
                rows={2}
                maxLength={500}
                autoComplete="street-address"
                placeholder="House, road, block…"
                value={draft.address}
                aria-invalid={Boolean(errors.address)}
                onChange={(event) =>
                  change(tab, (current) => ({
                    ...current,
                    address: event.target.value,
                  }))
                }
              />
              <FieldError message={errors.address} />
            </div>
          </fieldset>

          <section aria-labelledby="profile-location" className="space-y-3">
            <h2 id="profile-location" className="text-sm font-semibold">
              Location
            </h2>
            <AddressPicker
              key={tab}
              lat={draft.lat}
              lng={draft.lng}
              height="clamp(220px, 30vw, 300px)"
              onLocationChange={(lat, lng) =>
                change(tab, (current) => ({ ...current, lat, lng }))
              }
              onAddressResolved={(found) =>
                change(tab, (current) => {
                  const typed = current.address.trim();
                  const keepText =
                    Boolean(typed) && typed !== pinned.current[tab];
                  if (!keepText) pinned.current[tab] = pinAddressText(found);
                  return addressAtPin(current, found, keepText);
                })
              }
            />
            {draft.lat && draft.lng ? (
              <Button asChild variant="outline" className="h-10">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${draft.lat},${draft.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Map
                </a>
              </Button>
            ) : null}
          </section>

          <Label
            htmlFor="profile-default"
            className="flex min-h-10 w-fit items-center gap-2 font-normal"
          >
            <Checkbox
              id="profile-default"
              checked={defaultSlot === tab}
              // Set the other address as default to change it.
              disabled={defaultSlot === tab && start.defaultSlot === tab}
              onCheckedChange={(checked) =>
                setDefaultSlot(checked ? tab : start.defaultSlot)
              }
            />
            Set as default address
          </Label>
        </TabsContent>
      </Tabs>

      <div className="mt-4 grid grid-cols-2 gap-3 border-t pt-4 sm:flex sm:justify-end">
        <Button
          type="button"
          variant="outline"
          className="h-11 sm:min-w-28"
          disabled={save.isPending}
          onClick={onReset}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          className="h-11 sm:min-w-28"
          disabled={save.isPending}
        >
          {save.isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          Update
        </Button>
      </div>
    </form>
  );
}

function PasswordSection({
  changedAt,
  onChanged,
}: {
  changedAt: Date | string | null;
  onChanged: () => void;
}) {
  const { data: session } = authClient.useSession();
  const phoneNumber = (session?.user as { phoneNumber?: string | null })
    ?.phoneNumber;
  return (
    <section
      id="password"
      aria-labelledby="password-heading"
      className="scroll-mt-24 rounded-lg border bg-card p-4 sm:p-6"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="password-heading" className="text-sm font-semibold">
            Password and login security
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {changedAt
              ? `Last password change: ${format(new Date(changedAt), "d MMM yyyy")}`
              : "No password yet. Use Reset with OTP to create one."}
          </p>
        </div>
        <PasswordResetOtpDialog
          phoneNumber={phoneNumber}
          onChanged={onChanged}
        />
      </div>
      <ChangePasswordForm onChanged={onChanged} submitClassName="h-11" />
    </section>
  );
}

function TextField({
  id,
  label,
  value,
  error,
  hint,
  onChange,
  ...input
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  hint?: string;
  onChange?: (value: string) => void;
} & Pick<
  React.ComponentProps<typeof Input>,
  "type" | "autoComplete" | "placeholder" | "disabled"
>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        className="h-10"
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange?.(event.target.value)}
        {...input}
      />
      {error ? (
        <FieldError message={error} />
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  ) : null;
}
