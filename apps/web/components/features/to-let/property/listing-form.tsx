"use client";
import { toLetUnitCapabilities } from "@bikalpo-project/api/lib/tolet-categories";
import { isFacilityOffered, type ToLetFacilityKey } from "@bikalpo-project/api/lib/tolet-facilities";

import { isToLetPublicListingRenewalDue } from "@bikalpo-project/api/routers/helpers/tolet-marketplace-visibility";
import { normalizeBangladeshPhoneNumber } from "@bikalpo-project/auth/phone-identity";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  Info,
  Loader2,
  PauseCircle,
  QrCode,
  Save,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import AdditionalImagesUploader from "@/components/AdditionalImagesUploader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import {
  useCreateToLetUnit,
  useCreateToLetUnitListing,
  useUpdateToLetPropertyContact,
  useMyToLetProperty,
  useMyToLetUnitListing,
  usePauseToLetUnitListing,
  usePublishToLetUnitListing,
  useUpdateToLetUnitListing,
} from "@/hooks/use-to-let-property-api";
import { cn } from "@/lib/utils";
import {
  listingDraftSchema,
  listingPublishSchema,
  preferredTenantOptions,
  type ToLetListingFormValues,
} from "@/schema/to-let-listing.schema";
import type { UnitFormValues } from "@/schema/to-let-property.schema";
import fieldStyles from "./property-form-fields.module.css";
import { propertyFromResponse } from "./property-details-client";
import {
  ListingStatusBadge,
  PropertyDetailsSkeleton,
  PropertyErrorState,
  PropertyPageHeader,
} from "./property-ui";
import { PropertyVideoField } from "./property-video-field";
import {
  PropertyPhoneVerification,
  type PropertyPhoneProof,
} from "./property-phone-verification";
import { emptyUnit, parseUnitForm, UnitFieldSections } from "./unit-form";
import {
  humanize,
  type ToLetPropertyView,
  type ToLetUnitListingView,
  type ToLetUnitView,
} from "./types";

const steps = [
  { id: 1, label: "Unit Details" },
  { id: 2, label: "Facility" },
  { id: 3, label: "Rent" },
  { id: 4, label: "Review" },
] as const;

const lastStep = steps.length;

const stepSchemas = [
  listingPublishSchema.pick({
    preferredTenant: true,
    description: true,
    imageUrls: true,
    videoUrl: true,
  }),
  listingDraftSchema.pick({
    hasInternet: true,
    facilityInclusions: true,
    otherFacilities: true,
  }),
  listingPublishSchema.pick({
    availableFrom: true,
    monthlyRent: true,
    advanceAmount: true,
    securityDeposit: true,
    serviceCharge: true,
    parkingCharge: true,
    utilityCharge: true,
  }),
] as const;

type FieldErrors = Record<string, string>;

function listingFromResponse(
  data: unknown,
  key: "listing" | "previousListing" = "listing",
): ToLetUnitListingView | null {
  if (!data || typeof data !== "object" || !(key in data)) return null;
  const listing = (data as Record<string, unknown>)[key];
  return listing && typeof listing === "object"
    ? (listing as ToLetUnitListingView)
    : null;
}

/** The first day a leaving tenant's unit can be offered (YYYY-MM-DD, calendar arithmetic). */
function dayAfter(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + 1));
  return next.toISOString().slice(0, 10);
}

function today() {
  const current = new Date();
  const local = new Date(
    current.getTime() - current.getTimezoneOffset() * 60000,
  );
  return local.toISOString().slice(0, 10);
}

function initialValues(
  property: ToLetPropertyView,
  unit: ToLetUnitView,
  current: ToLetUnitListingView | null,
  previous: ToLetUnitListingView | null = null,
): ToLetListingFormValues {
  // A relisted unit starts from its last closed listing; only the date is new.
  const listing = current ?? previous;
  return {
    title: listing?.title ?? `${property.name} - ${unit.name}`,
    description: listing?.description ?? unit.description ?? "",
    monthlyRent: listing?.monthlyRent ?? 0,
    monthlyRentVisible: listing?.monthlyRentVisible ?? true,
    advanceAmount: listing?.advanceAmount ?? 0,
    advanceAmountVisible: listing?.advanceAmountVisible ?? true,
    securityDeposit: listing?.securityDeposit ?? 0,
    securityDepositVisible: listing?.securityDepositVisible ?? true,
    serviceCharge: listing?.serviceCharge ?? 0,
    serviceChargeVisible: listing?.serviceChargeVisible ?? true,
    serviceChargeIncluded: listing?.serviceChargeIncluded ?? false,
    parkingCharge: listing?.parkingCharge ?? 0,
    parkingChargeVisible: listing?.parkingChargeVisible ?? true,
    parkingChargeIncluded: listing?.parkingChargeIncluded ?? false,
    utilityCharge: listing?.utilityCharge ?? 0,
    utilityChargeVisible: listing?.utilityChargeVisible ?? true,
    utilityChargeIncluded: listing?.utilityChargeIncluded ?? false,
    availableFrom:
      current?.availableFrom ??
      (unit.tenantUntil ? dayAfter(unit.tenantUntil) : today()),
    preferredTenant: listing?.preferredTenant ?? "any",
    hasInternet: listing?.hasInternet ?? false,
    facilityInclusions: listing?.facilityInclusions ?? {},
    otherFacilities: listing?.otherFacilities ?? "",
    imageUrls: listing?.imageUrls ?? unit.imageUrls,
    videoUrl: listing?.videoUrl ?? "",
    tourUrl: listing?.tourUrl ?? "",
    visibility: listing?.visibility ?? "public",
  };
}

function fieldErrors(issues: Array<{ path: PropertyKey[]; message: string }>) {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-xs text-red-600">
      {message}
    </p>
  ) : null;
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
      <h2 className="font-semibold text-foreground">{title}</h2>
      {description ? (
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      ) : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ReadonlyField({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <div className="flex min-h-10 items-center rounded-md border border-border bg-muted/30 px-3 text-sm font-medium text-foreground">
        {value}
      </div>
    </div>
  );
}

function MoneyField({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  error?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
          ৳
        </span>
        <Input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          value={value === 0 ? "" : String(value)}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 10);
            onChange(digits ? Number(digits) : 0);
          }}
          className="pl-8"
          aria-invalid={Boolean(error)}
        />
      </div>
      <FieldError message={error} />
    </div>
  );
}

function YesNoField({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <RadioGroup
        value={value ? "yes" : "no"}
        disabled
        aria-label={label}
        className="flex min-h-10 items-center gap-6 rounded-md border border-border bg-muted/30 px-3"
      >
        {(["yes", "no"] as const).map((option) => (
          <span key={option} className="flex items-center gap-2 text-sm text-foreground">
            <RadioGroupItem value={option} className="disabled:opacity-100" />
            {option === "yes" ? "Yes" : "No"}
          </span>
        ))}
      </RadioGroup>
    </div>
  );
}

function InfoNote({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground">
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function formatMoney(value: number) {
  return `৳${value.toLocaleString("en-BD")}`;
}

function ordinalSuffix(value: number) {
  const remainder = Math.abs(value) % 100;
  if (remainder >= 11 && remainder <= 13) return "th";
  if (remainder % 10 === 1) return "st";
  if (remainder % 10 === 2) return "nd";
  if (remainder % 10 === 3) return "rd";
  return "th";
}

function formatFloor(value: number) {
  if (value === 0) return "Ground Floor";
  if (value < 0) return `Basement ${Math.abs(value)}`;
  return `${value}${ordinalSuffix(value)} Floor`;
}

function ListingStepper({
  currentStep,
  onSelect,
}: {
  currentStep: number;
  onSelect?: (step: number) => void;
}) {
  return (
    <nav
      aria-label="Listing creation progress"
      className="rounded-lg border border-border bg-card px-3 py-4 sm:px-5"
    >
      <ol className="flex items-center">
        {steps.map((step, index) => {
          const active = currentStep === step.id;
          const completed = currentStep > step.id;
          return (
            <li key={step.id} className="flex flex-1 items-center">
              <button
                type="button"
                disabled={!onSelect}
                onClick={() => onSelect?.(step.id)}
                className="flex min-w-0 flex-col items-center gap-1 disabled:cursor-default"
                aria-label={`Step ${step.id}: ${step.label}`}
                aria-current={active ? "step" : undefined}
              >
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full border text-xs font-semibold",
                    active
                      ? "border-primary text-primary ring-4 ring-primary/10"
                      : completed
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground",
                  )}
                >
                  {completed ? <Check className="size-4" /> : step.id}
                </span>
                <span
                  className={cn(
                    "hidden text-xs sm:block",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {step.label}
                </span>
              </button>
              {index < steps.length - 1 ? (
                <span
                  className={cn(
                    "mx-1 h-px flex-1 sm:mx-3",
                    completed ? "bg-primary" : "bg-muted",
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function LoadedListingForm({
  property,
  unit,
  listing,
  previousListing = null,
  initialStep = 1,
  initialOverrides,
}: {
  property: ToLetPropertyView;
  unit: ToLetUnitView;
  listing: ToLetUnitListingView | null;
  previousListing?: ToLetUnitListingView | null;
  initialStep?: number;
  initialOverrides?: Partial<ToLetListingFormValues>;
}) {
  const router = useRouter();
  const createListing = useCreateToLetUnitListing();
  const updateListing = useUpdateToLetUnitListing();
  const publishListing = usePublishToLetUnitListing();
  const pauseListing = usePauseToLetUnitListing();
  const [currentStep, setCurrentStep] = useState(initialStep);
  const [values, setValues] = useState(() => ({
    ...initialValues(property, unit, listing, previousListing),
    ...initialOverrides,
  }));
  const capabilities = toLetUnitCapabilities(unit.unitType);
  const residentialUnit = capabilities.bedrooms;
  const showBathrooms = capabilities.bathrooms;
  const showBalconies = capabilities.balconies;
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmed, setConfirmed] = useState(false);
  const updateContact = useUpdateToLetPropertyContact();
  const [savedContact, setSavedContact] = useState({
    name: property.ownerName,
    phone: property.mobileNumber,
  });
  const [contactName, setContactName] = useState(property.ownerName);
  const [contactPhone, setContactPhone] = useState(property.mobileNumber);
  const [phoneProof, setPhoneProof] = useState<PropertyPhoneProof | null>(null);
  const normalizedContactPhone = normalizeBangladeshPhoneNumber(contactPhone);
  const contactPhoneChanged =
    normalizedContactPhone !==
    (normalizeBangladeshPhoneNumber(savedContact.phone) ?? savedContact.phone);
  const contactDirty =
    contactName.trim() !== savedContact.name || contactPhoneChanged;
  const contactPhoneVerified =
    Boolean(normalizedContactPhone) && phoneProof?.phone === normalizedContactPhone;
  // Step 3 always asks for the captcha. Remember the number it was solved for:
  // saving a changed contact consumes the proof, but the check still stands.
  const [captchaPhone, setCaptchaPhone] = useState<string | null>(null);
  const captchaPassed =
    Boolean(normalizedContactPhone) && captchaPhone === normalizedContactPhone;
  // A facility the building has can be switched off for this unit. One the
  // building lacks stays off here; it is changed on the property itself.
  const unitFacility = (key: ToLetFacilityKey, label: string, buildingHasIt: boolean) => ({
    key,
    label,
    available: isFacilityOffered(values.facilityInclusions, key, buildingHasIt),
    onChange: buildingHasIt
      ? (available: boolean) => {
          const others = (values.facilityInclusions.notAvailable ?? []).filter((item) => item !== key);
          update("facilityInclusions", {
            ...values.facilityInclusions,
            notAvailable: available ? others : [...others, key],
          });
        }
      : undefined,
  });
  const facilities: ReadonlyArray<{
    key: ToLetFacilityKey;
    label: string;
    available: boolean;
    onChange?: (available: boolean) => void;
  }> = [
    unitFacility("water", "Water Supply", property.hasWaterSupply),
    unitFacility("gas", "Gas", property.hasGasConnection),
    unitFacility("electricity", "Electricity", property.hasElectricity),
    {
      key: "internet",
      label: "Internet",
      available: values.hasInternet,
      onChange: (available) => update("hasInternet", available),
    },
    unitFacility("lift", "Lift", property.hasLift),
    unitFacility("parking", "Parking", property.hasParking),
    unitFacility("generator", "Generator", property.hasGenerator),
    unitFacility("furnished", "Furnished", unit.isFurnished),
  ];
  const isPublicListingRenewalDue = listing
    ? isToLetPublicListingRenewalDue({
        listingStatus: listing.status,
        visibility: listing.visibility,
        unitStatus: unit.status,
        publishedAt: listing.publishedAt ? new Date(listing.publishedAt) : null,
        createdAt: new Date(listing.createdAt),
      })
    : false;

  const isPending =
    updateContact.isPending ||
    createListing.isPending ||
    updateListing.isPending ||
    publishListing.isPending ||
    pauseListing.isPending;

  const update = <K extends keyof ToLetListingFormValues>(
    key: K,
    value: ToLetListingFormValues[K],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const setAmountVisible = (visible: boolean) => {
    setValues((current) => ({
      ...current,
      monthlyRentVisible: visible,
      advanceAmountVisible: visible,
      securityDepositVisible: visible,
      serviceChargeVisible: visible,
      parkingChargeVisible: visible,
      utilityChargeVisible: visible,
    }));
  };

  const validateStep = () => {
    if (currentStep === lastStep) return true;
    const schema = stepSchemas[currentStep - 1];
    const result = schema.safeParse(values);
    if (result.success) {
      setErrors({});
      return true;
    }
    setErrors(fieldErrors(result.error.issues));
    toast.error("Please review the highlighted listing fields");
    return false;
  };

  const saveContactIfChanged = async () => {
    if (!captchaPassed) {
      setErrors((current) => ({
        ...current,
        contactPhone: normalizedContactPhone
          ? "Verify the contact number with the captcha first"
          : "Enter a valid Bangladesh mobile number",
      }));
      toast.error("Please complete the captcha");
      return false;
    }
    if (!contactDirty) return true;
    const contactErrors: FieldErrors = {};
    if (contactName.trim().length < 2) {
      contactErrors.contactName = "Enter the contact person's name";
    }
    if (!normalizedContactPhone) {
      contactErrors.contactPhone = "Enter a valid Bangladesh mobile number";
    } else if (contactPhoneChanged && !contactPhoneVerified) {
      contactErrors.contactPhone = "Verify the new contact number first";
    }
    if (Object.keys(contactErrors).length > 0) {
      setErrors((current) => ({ ...current, ...contactErrors }));
      toast.error("Please review the contact details");
      return false;
    }
    try {
      const result = await updateContact.mutateAsync({
        propertyCode: property.propertyCode,
        ownerName: contactName.trim(),
        mobileNumber: normalizedContactPhone ?? contactPhone,
        phoneVerificationProof: contactPhoneChanged ? phoneProof?.proof : undefined,
      });
      setSavedContact({
        name: result.contact.ownerName,
        phone: result.contact.mobileNumber,
      });
      setContactName(result.contact.ownerName);
      setContactPhone(result.contact.mobileNumber);
      setPhoneProof(null);
      return true;
    } catch {
      return false;
    }
  };

  const next = async () => {
    if (!validateStep()) return;
    if (currentStep === 3 && !(await saveContactIfChanged())) return;
    setCurrentStep((step) => Math.min(lastStep, step + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const back = () => {
    setErrors({});
    setCurrentStep((step) => Math.max(1, step - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async (publishAfterSave: boolean) => {
    const schema = publishAfterSave ? listingPublishSchema : listingDraftSchema;
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      toast.error(
        publishAfterSave
          ? "Complete the required fields before publishing"
          : "Please review the listing fields",
      );
      return;
    }

    try {
      let listingCode = listing?.listingCode;
      if (listingCode) {
        const result = await updateListing.mutateAsync({
          propertyCode: property.propertyCode,
          unitCode: unit.unitCode,
          listingCode,
          data: parsed.data,
        });
        listingCode = result.listing.listingCode;
      } else {
        const result = await createListing.mutateAsync({
          propertyCode: property.propertyCode,
          unitCode: unit.unitCode,
          data: parsed.data,
        });
        listingCode = result.listing.listingCode;
      }

      if (publishAfterSave) {
        await publishListing.mutateAsync({
          propertyCode: property.propertyCode,
          unitCode: unit.unitCode,
          listingCode,
        });
        router.push(
          `/account/to-let/properties/${property.propertyCode}?unit=${unit.unitCode}`,
        );
        return;
      }
      setCurrentStep(lastStep);
      router.refresh();
    } catch {
      // Mutation hooks display the API error.
    }
  };

  const pause = async () => {
    if (!listing) return;
    try {
      await pauseListing.mutateAsync({
        propertyCode: property.propertyCode,
        unitCode: unit.unitCode,
        listingCode: listing.listingCode,
      });
      router.refresh();
    } catch {
      // Mutation hook displays the API error.
    }
  };

  const renewVisibility = async () => {
    if (!listing || !isPublicListingRenewalDue) return;
    try {
      await publishListing.mutateAsync({
        propertyCode: property.propertyCode,
        unitCode: unit.unitCode,
        listingCode: listing.listingCode,
      });
      router.refresh();
    } catch {
      // Mutation hook displays the API error.
    }
  };

  const liveHref =
    listing?.visibility === "public"
      ? `/to-let/listings/${listing.listingCode}`
      : `/to-let/qr/${property.qrToken}`;

  return (
    <div className="space-y-5">
      <PropertyPageHeader
        title={listing ? "Manage To-Let Listing" : "Create To-Let Listing"}
        description={`${property.name} · ${unit.name} · ${unit.unitCode}`}
        backHref={`/account/to-let/properties/${property.propertyCode}/units/${unit.unitCode}`}
        action={
          isPublicListingRenewalDue ? (
            <Button
              type="button"
              onClick={renewVisibility}
              disabled={isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {publishListing.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Upload />
              )}
              Renew visibility
            </Button>
          ) : listing?.status === "active" ? (
            <Button variant="outline" asChild>
              <Link href={liveHref} target="_blank" prefetch={false}>
                <ExternalLink /> Open Listing Page
              </Link>
            </Button>
          ) : null
        }
      />

      {listing ? (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <ListingStatusBadge status={listing.status} />
            <Badge variant="outline">
              {listing.visibility === "public" ? "Public" : "QR Only"}
            </Badge>
            <span className="font-mono text-xs text-muted-foreground">
              {listing.listingCode}
            </span>
          </div>
          <div className="text-sm text-muted-foreground">
            {formatMoney(listing.monthlyRent)} / month · {listing.viewCount}{" "}
            views
          </div>
        </div>
      ) : null}

      <ListingStepper
        currentStep={currentStep}
        onSelect={(step) => {
          setErrors({});
          setCurrentStep(step);
        }}
      />

      {currentStep === 1 ? (
        <FormSection title="Step 1: Unit Details">
          {/* Unit facts are read-only here; this is the one way to correct them. */}
          <div className="mb-4 flex justify-end">
            <Link
              href={`/account/to-let/properties/${property.propertyCode}/units/${unit.unitCode}/edit`}
              className="text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Edit Unit Details
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ReadonlyField label="Property ID *" value={property.propertyCode} />
            <ReadonlyField label="Property Name" value={property.name} />
            <ReadonlyField
              label="Unit Name / Number *"
              value={`${unit.name} · ${unit.unitCode}`}
            />
            <ReadonlyField
              label="Listing Category *"
              value={humanize(unit.unitType)}
            />
            <ReadonlyField
              label="Floor Number *"
              value={formatFloor(unit.floorNumber)}
            />
            <ReadonlyField
              label="Unit Size *"
              value={`${unit.sizeSqFt.toLocaleString("en-BD")} Sq.ft`}
            />
            {residentialUnit ? (
              <ReadonlyField label="Bedrooms *" value={unit.bedrooms} />
            ) : null}
            {showBathrooms ? (
              <ReadonlyField label="Bathrooms *" value={unit.bathrooms} />
            ) : null}
            {showBalconies ? (
              <ReadonlyField label="Balcony" value={unit.balconies} />
            ) : null}
            {residentialUnit ? (
              <>
                <YesNoField label="Kitchen" value={unit.hasKitchen} />
                <YesNoField label="Drawing Room" value={unit.hasDrawingRoom} />
                <YesNoField label="Dining Space" value={unit.hasDiningSpace} />
              </>
            ) : null}
            <div className="space-y-2 sm:col-span-2">
              <Label>Preferred Tenant *</Label>
              <RadioGroup
                value={values.preferredTenant}
                onValueChange={(value) =>
                  update(
                    "preferredTenant",
                    value as ToLetListingFormValues["preferredTenant"],
                  )
                }
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                aria-invalid={Boolean(errors.preferredTenant)}
                aria-describedby="preferred-tenant-help"
              >
                {preferredTenantOptions
                  .filter(
                    (option) =>
                      option.value !== "female" ||
                      values.preferredTenant === "female",
                  )
                  .map((option) => (
                    <label
                      key={option.value}
                      htmlFor={`preferred-${option.value}`}
                      className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm text-foreground"
                    >
                      <RadioGroupItem
                        id={`preferred-${option.value}`}
                        value={option.value}
                      />
                      {option.label}
                    </label>
                  ))}
              </RadioGroup>
              <InfoNote id="preferred-tenant-help">
                Select the type of tenant you prefer for this unit. Select
                &ldquo;Any&rdquo; if there is no tenant-type restriction.
              </InfoNote>
              <FieldError message={errors.preferredTenant} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="listing-description">Property Description</Label>
              <Textarea
                id="listing-description"
                rows={5}
                value={values.description}
                onChange={(event) => update("description", event.target.value)}
                placeholder="Describe this unit"
                aria-invalid={Boolean(errors.description)}
              />
              <FieldError message={errors.description} />
            </div>
            <div className="space-y-2">
              <Label>Unit Photos *</Label>
              <AdditionalImagesUploader
                value={values.imageUrls}
                onChange={(urls) => update("imageUrls", urls)}
                folder="to-let/listings"
                maxFiles={12}
                hideTitle
                compact
              />
              <FieldError message={errors.imageUrls} />
            </div>
            <div className="space-y-2">
              <Label>Unit / Listing Video (Optional)</Label>
              <PropertyVideoField
                value={values.videoUrl}
                onChange={(url) => update("videoUrl", url)}
                invalid={Boolean(errors.videoUrl)}
                subjectLabel="Unit / listing video"
              />
              <FieldError message={errors.videoUrl} />
            </div>
          </div>
        </FormSection>
      ) : null}

      {currentStep === 2 ? (
        <FormSection title="Step 2: Facilities">
          <div className="space-y-2">
            <InfoNote>Select the facilities available in this unit.</InfoNote>
            <InfoNote>
              &ldquo;Included&rdquo; means the facility/charge is included in
              the monthly rent. &ldquo;Excluded&rdquo; means the
              facility/charge is not included in the monthly rent and may be
              charged separately.
            </InfoNote>
          </div>
          <div className="mt-5 max-w-xl space-y-5">
            {facilities.map((facility) => {
              const id = `facility-${facility.key}`;
              const inclusion = values.facilityInclusions[facility.key];
              return (
                <div key={facility.key} className="space-y-2">
                  <p className="text-sm font-medium text-foreground">
                    {facility.label}
                  </p>
                  {/* One row on every width: the name shrinks (ellipsis), the two choices never wrap. */}
                  <div className="flex min-h-12 items-center justify-between gap-3 rounded-md border border-border px-3 py-2 sm:gap-4 sm:px-4">
                    <label
                      htmlFor={id}
                      className={cn(
                        "flex min-w-0 items-center gap-2 text-sm text-foreground",
                        facility.onChange ? "cursor-pointer" : "cursor-default",
                      )}
                    >
                      <Checkbox
                        id={id}
                        checked={facility.available}
                        disabled={!facility.onChange}
                        className="disabled:opacity-100"
                        onCheckedChange={(checked) =>
                          facility.onChange?.(checked === true)
                        }
                      />
                      <span className="truncate">{facility.label}</span>
                    </label>
                    <RadioGroup
                      aria-label={`${facility.label} rent inclusion`}
                      disabled={!facility.available}
                      value={
                        !facility.available
                          ? "excluded"
                          : inclusion === true
                            ? "included"
                            : inclusion === false
                              ? "excluded"
                              : ""
                      }
                      onValueChange={(value) =>
                        update("facilityInclusions", {
                          ...values.facilityInclusions,
                          [facility.key]: value === "included",
                        })
                      }
                      className="flex w-auto shrink-0 gap-3 sm:gap-4"
                    >
                      {(["included", "excluded"] as const).map((option) => (
                        <label
                          key={option}
                          htmlFor={`${id}-${option}`}
                          className="flex cursor-pointer items-center gap-1.5 text-[13px] whitespace-nowrap text-foreground sm:text-sm"
                        >
                          <RadioGroupItem id={`${id}-${option}`} value={option} />
                          {option === "included" ? "Included" : "Excluded"}
                        </label>
                      ))}
                    </RadioGroup>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-5 space-y-1.5">
            <Label htmlFor="other-facilities">Other Facilities</Label>
            <Textarea
              id="other-facilities"
              rows={3}
              value={values.otherFacilities}
              onChange={(event) =>
                update("otherFacilities", event.target.value)
              }
              placeholder="Rooftop, kids zone, garden, nearby services..."
            />
            <FieldError message={errors.otherFacilities} />
          </div>
        </FormSection>
      ) : null}

      {currentStep === 3 ? (
        <FormSection title="Step 3: Rent">
          <div className="space-y-2">
            <Label>Amount Visibility</Label>
            <RadioGroup
              value={values.monthlyRentVisible ? "open" : "hide"}
              onValueChange={(value) => setAmountVisible(value === "open")}
              className="flex gap-6"
              aria-describedby="amount-visibility-help"
            >
              {(["open", "hide"] as const).map((option) => (
                <label
                  key={option}
                  htmlFor={`amount-${option}`}
                  className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-foreground"
                >
                  <RadioGroupItem id={`amount-${option}`} value={option} />
                  {option === "open" ? "Open" : "Hide"}
                </label>
              ))}
            </RadioGroup>
            <InfoNote id="amount-visibility-help">
              Select &ldquo;Open&rdquo; when you want visitors to see the amount
              before contacting you. Select &ldquo;Hide&rdquo; when you do not
              want the amount publicly displayed.
            </InfoNote>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <MoneyField
              id="monthly-rent"
              label="Rent"
              value={values.monthlyRent}
              error={errors.monthlyRent}
              onChange={(value) => update("monthlyRent", value)}
            />
            <MoneyField
              id="advance-amount"
              label="Advance"
              value={values.advanceAmount}
              error={errors.advanceAmount}
              onChange={(value) => update("advanceAmount", value)}
            />
            <MoneyField
              id="security-deposit"
              label="Security Deposit"
              value={values.securityDeposit}
              error={errors.securityDeposit}
              onChange={(value) => update("securityDeposit", value)}
            />
            <MoneyField
              id="service-charge"
              label="Service Charge"
              value={values.serviceCharge}
              error={errors.serviceCharge}
              onChange={(value) => update("serviceCharge", value)}
            />
            <MoneyField
              id="parking-charge"
              label="Parking"
              value={values.parkingCharge}
              error={errors.parkingCharge}
              onChange={(value) => update("parkingCharge", value)}
            />
            <MoneyField
              id="utility-charge"
              label="Utility Charge"
              value={values.utilityCharge}
              error={errors.utilityCharge}
              onChange={(value) => update("utilityCharge", value)}
            />
            <div className="space-y-1.5">
              <Label htmlFor="contact-person">Contact Person</Label>
              <Input
                id="contact-person"
                value={contactName}
                onChange={(event) => {
                  setContactName(event.target.value);
                  setErrors(({ contactName: _removed, ...rest }) => rest);
                }}
                autoComplete="name"
                aria-invalid={Boolean(errors.contactName)}
              />
              <FieldError message={errors.contactName} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact-number">Contact Number</Label>
              <Input
                id="contact-number"
                type="tel"
                inputMode="tel"
                value={contactPhone}
                onChange={(event) => {
                  setContactPhone(event.target.value);
                  setErrors(({ contactPhone: _removed, ...rest }) => rest);
                }}
                autoComplete="tel"
                className="font-mono tabular-nums"
                aria-invalid={Boolean(errors.contactPhone)}
              />
              <FieldError message={errors.contactPhone} />
            </div>
            {normalizedContactPhone ? (
              <div className="sm:col-span-2">
                <PropertyPhoneVerification
                  phone={contactPhone}
                  verified={captchaPassed}
                  onVerified={(proof) => {
                    setPhoneProof(proof);
                    setCaptchaPhone(proof.phone);
                    setErrors(({ contactPhone: _removed, ...rest }) => rest);
                  }}
                />
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <InfoNote>
                Complete the captcha to continue. Changing the contact updates
                it for every listing in this property.
              </InfoNote>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="available-from">Available From</Label>
              <Input
                id="available-from"
                type="date"
                min={unit.tenantUntil ? dayAfter(unit.tenantUntil) : undefined}
                value={values.availableFrom}
                onChange={(event) =>
                  update("availableFrom", event.target.value)
                }
                aria-invalid={Boolean(errors.availableFrom)}
              />
              <FieldError message={errors.availableFrom} />
              {unit.status === "occupied" ? (
                <InfoNote>
                  {unit.tenantUntil
                    ? `The current tenant stays until ${unit.tenantUntil}. This listing can start from ${dayAfter(unit.tenantUntil)}, and new booking requests can be accepted from that date.`
                    : "A tenant lives here and has not given notice yet. People can send booking requests, but you can accept one only after the unit is vacant."}
                </InfoNote>
              ) : null}
            </div>
          </div>
        </FormSection>
      ) : null}

      {currentStep === 4 ? (
        <div className="space-y-5">
          <FormSection title="Step 4: Review & Publish">
            <dl className="divide-y divide-border">
              {[
                ["Property", property.name],
                ["Unit", unit.name],
                ["Category", humanize(unit.unitType)],
                ["Location", `${property.area}, ${property.district}`],
                [
                  "Preferred Tenant",
                  preferredTenantOptions.find(
                    (option) => option.value === values.preferredTenant,
                  )?.label ?? values.preferredTenant,
                ],
                ["Rent", formatMoney(values.monthlyRent)],
                ["Advance", formatMoney(values.advanceAmount)],
                ["Contact Person", savedContact.name],
                ["Contact Number", savedContact.phone],
                ["Available From", values.availableFrom],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]"
                >
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="text-sm font-medium text-foreground">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 border-t border-border pt-5">
              <h3 className="text-sm font-semibold text-foreground">
                Facilities
              </h3>
              <div className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2">
                {[
                  ...facilities.map(
                    (facility) => [facility.label, facility.available] as const,
                  ),
                  ["Security", property.hasSecurityGuard] as const,
                  ["CCTV", property.hasCctv] as const,
                ]
                  .filter(([, available]) => available)
                  .map(([label]) => (
                    <div
                      key={label}
                      className="flex items-center gap-2 text-sm text-foreground"
                    >
                      <Check className="size-4 text-emerald-600" /> {label}
                    </div>
                  ))}
              </div>
              {values.otherFacilities ? (
                <p className="mt-3 text-sm leading-6 text-muted-foreground">
                  {values.otherFacilities}
                </p>
              ) : null}
            </div>

            <div className="mt-6 border-t border-border pt-5">
              <h3 className="text-sm font-semibold text-foreground">
                Publishing Information
              </h3>
              <dl className="mt-3 grid gap-1 sm:grid-cols-[10rem_1fr]">
                <dt className="text-sm text-muted-foreground">Price Visibility</dt>
                <dd className="text-sm font-medium text-foreground">
                  {values.monthlyRentVisible ? "Open" : "Hide"}
                </dd>
              </dl>
              <label
                htmlFor="listing-confirm"
                className="mt-4 flex cursor-pointer items-start gap-2 text-sm text-foreground"
              >
                <Checkbox
                  id="listing-confirm"
                  checked={confirmed}
                  onCheckedChange={(checked) => setConfirmed(checked === true)}
                  className="mt-0.5"
                />
                I confirm that the information provided for this rental listing
                is accurate.
              </label>
            </div>
          </FormSection>

          {listing?.status === "active" ? (
            <FormSection title="Listing Published Successfully">
              <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold text-emerald-900">
                    {listing.listingCode}
                  </p>
                  <p className="mt-1 text-sm text-emerald-700">
                    Status · Active
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild className="bg-primary text-primary-foreground hover:bg-primary/90">
                  <Link href={liveHref} target="_blank" prefetch={false}>
                    <Eye /> View Listing
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(1)}
                >
                  Edit Listing
                </Button>
                <Button variant="outline" asChild>
                  <Link href={`/to-let/qr/${property.qrToken}`} target="_blank">
                    <QrCode /> Share QR Code
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link
                    href={`/account/to-let/properties/${property.propertyCode}`}
                  >
                    Create Another Listing
                  </Link>
                </Button>
              </div>
            </FormSection>
          ) : null}
        </div>
      ) : null}

      <div className="sticky bottom-(--phone-bar,0px) z-10 -mx-4 border-t border-border bg-card px-4 py-4 sm:static sm:mx-0 sm:rounded-lg sm:border sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {currentStep > 1 ? (
            <Button
              type="button"
              variant="outline"
              onClick={back}
              disabled={isPending}
            >
              <ArrowLeft /> Back
            </Button>
          ) : (
            <span />
          )}

          {currentStep < lastStep ? (
            <Button
              type="button"
              onClick={() => void next()}
              disabled={isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Save &amp; Continue <ArrowRight />
            </Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              {listing?.status === "active" ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => save(false)}
                    disabled={isPending}
                  >
                    {isPending ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Save />
                    )}
                    Save Changes
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="text-amber-700"
                        disabled={isPending}
                      >
                        <PauseCircle /> Unpublish
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          Unpublish this listing?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          It will disappear from the To-Let landing/search
                          results and the Property QR page. You can edit and
                          publish it again later.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={pause}>
                          Unpublish Listing
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </>
              ) : (
                <Button
                  type="button"
                  onClick={() => save(true)}
                  disabled={isPending || !confirmed}
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {isPending ? <Loader2 className="animate-spin" /> : null}
                  {listing?.status === "paused" ? "Publish Again" : "Publish"}
                  {isPending ? null : <ArrowRight />}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ListingForm({
  propertyCode,
  unitCode,
}: {
  propertyCode: string;
  unitCode: string;
}) {
  const propertyQuery = useMyToLetProperty(propertyCode);
  const listingQuery = useMyToLetUnitListing(propertyCode, unitCode);

  if (propertyQuery.isLoading || listingQuery.isLoading) {
    return <PropertyDetailsSkeleton />;
  }
  if (propertyQuery.isError || listingQuery.isError) {
    return (
      <PropertyErrorState
        message="This Unit listing could not be loaded."
        onRetry={() => {
          propertyQuery.refetch();
          listingQuery.refetch();
        }}
      />
    );
  }

  const property = propertyFromResponse(propertyQuery.data);
  const unit = property?.units?.find(
    (candidate: ToLetUnitView) => candidate.unitCode === unitCode,
  );
  if ((!property || !unit) && propertyQuery.isFetching) {
    return <PropertyDetailsSkeleton />;
  }
  if (!property || !unit) {
    return <PropertyErrorState message="This Unit could not be found." />;
  }
  if (property.status === "blocked") {
    return (
      <PropertyErrorState message="This Property is blocked and cannot publish a listing." />
    );
  }
  if (unit.status !== "vacant" && unit.status !== "occupied") {
    return (
      <PropertyErrorState message="Only a Vacant or Rented Unit can publish a To-Let listing." />
    );
  }

  const listing = listingFromResponse(listingQuery.data);
  return (
    <LoadedListingForm
      key={listing?.listingCode ?? "new"}
      property={property}
      unit={unit}
      listing={listing}
      previousListing={listingFromResponse(listingQuery.data, "previousListing")}
    />
  );
}

function LoadedNewListingWizard({ property }: { property: ToLetPropertyView }) {
  const createUnit = useCreateToLetUnit();
  const [unitValues, setUnitValues] = useState<UnitFormValues>(emptyUnit);
  const [unitErrors, setUnitErrors] = useState<Record<string, string>>({});
  const [preferredTenant, setPreferredTenant] =
    useState<ToLetListingFormValues["preferredTenant"]>("any");
  const [videoUrl, setVideoUrl] = useState("");
  const [createdUnit, setCreatedUnit] = useState<ToLetUnitView | null>(null);

  if (createdUnit) {
    return (
      <LoadedListingForm
        property={property}
        unit={createdUnit}
        listing={null}
        initialStep={2}
        initialOverrides={{ preferredTenant, videoUrl }}
      />
    );
  }

  const saveUnit = async () => {
    const parsed = parseUnitForm(unitValues, true);
    if (!parsed.ok) {
      setUnitErrors(parsed.errors);
      toast.error("Please review the highlighted unit fields");
      return;
    }
    try {
      const result = await createUnit.mutateAsync({
        propertyCode: property.propertyCode,
        data: {
          ...parsed.data,
          description: parsed.data.description || undefined,
        },
      });
      const unit = result.unit as unknown as ToLetUnitView;
      // Keep the URL resumable: a refresh reopens this unit's listing form.
      window.history.replaceState(
        null,
        "",
        `/account/to-let/properties/${property.propertyCode}/units/${unit.unitCode}/listing`,
      );
      setCreatedUnit(unit);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      // The mutation hook displays the API error.
    }
  };

  return (
    <div className={`${fieldStyles.fields} space-y-5`}>
      <PropertyPageHeader
        title="Create To-Let Listing"
        description={`${property.name} · ${property.propertyCode}`}
        backHref={`/account/to-let/properties/${property.propertyCode}`}
      />

      <ListingStepper currentStep={1} />

      <UnitFieldSections
        property={property}
        values={unitValues}
        setValues={setUnitValues}
        errors={unitErrors}
        setErrors={setUnitErrors}
        requirePhotos
      />

      <FormSection title="Preferred tenant & video">
        <div className="grid gap-5">
          <div className="space-y-2">
            <Label>Preferred Tenant *</Label>
            <RadioGroup
              value={preferredTenant}
              onValueChange={(value) =>
                setPreferredTenant(
                  value as ToLetListingFormValues["preferredTenant"],
                )
              }
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
              aria-describedby="new-preferred-tenant-help"
            >
              {preferredTenantOptions
                .filter((option) => option.value !== "female")
                .map((option) => (
                  <label
                    key={option.value}
                    htmlFor={`new-preferred-${option.value}`}
                    className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm text-foreground"
                  >
                    <RadioGroupItem
                      id={`new-preferred-${option.value}`}
                      value={option.value}
                    />
                    {option.label}
                  </label>
                ))}
            </RadioGroup>
            <InfoNote id="new-preferred-tenant-help">
              Select the type of tenant you prefer for this unit. Select
              &ldquo;Any&rdquo; if there is no tenant-type restriction.
            </InfoNote>
          </div>
          <div className="space-y-2">
            <Label>Unit / Listing Video (Optional)</Label>
            <PropertyVideoField
              value={videoUrl}
              onChange={setVideoUrl}
              subjectLabel="Unit / listing video"
            />
          </div>
        </div>
      </FormSection>

      <div className="sticky bottom-(--phone-bar,0px) z-10 -mx-4 border-t border-border bg-card px-4 py-4 sm:static sm:mx-0 sm:rounded-lg sm:border sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" asChild>
            <Link href={`/account/to-let/properties/${property.propertyCode}`}>
              Cancel
            </Link>
          </Button>
          <Button
            type="button"
            onClick={() => void saveUnit()}
            disabled={createUnit.isPending}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {createUnit.isPending ? <Loader2 className="animate-spin" /> : null}
            Save &amp; Continue
            {createUnit.isPending ? null : <ArrowRight />}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function NewListingWizard({ propertyCode }: { propertyCode: string }) {
  const query = useMyToLetProperty(propertyCode);
  if (query.isLoading) return <PropertyDetailsSkeleton />;
  if (query.isError) {
    return <PropertyErrorState onRetry={() => query.refetch()} />;
  }
  const property = propertyFromResponse(query.data);
  if (!property) {
    return <PropertyErrorState message="This property could not be found." />;
  }
  if (property.status === "blocked") {
    return (
      <PropertyErrorState message="This Property is blocked and cannot publish a listing." />
    );
  }
  return <LoadedNewListingWizard property={property} />;
}
