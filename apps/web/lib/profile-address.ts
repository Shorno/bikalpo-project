import type { ResolvedAddress } from "@/components/shared/address-picker";
import {
  bangladeshDivisions,
  normalizeBangladeshDistrict,
  normalizeBangladeshDivision,
} from "@/constants/bangladesh-locations";
import { applyMapLocation } from "@/lib/business-map-location";

export type ProfileAddressSlot = "home" | "delivery";

/** One tab of the profile page while it is edited. */
export type AddressDraft = {
  division: string;
  district: string;
  upazila: string;
  area: string;
  address: string;
  postalCode: string;
  lat: string;
  lng: string;
};

type SavedAddress = {
  address: string;
  city: string;
  division: string | null;
  district: string | null;
  upazila: string | null;
  area: string | null;
  postalCode: string | null;
  lat: string | null;
  lng: string | null;
};

export type AddressErrors = Partial<
  Record<"division" | "district" | "upazila" | "area" | "address", string>
>;

/** A district name as the dropdowns write it, with its division. */
function listedDistrict(names: string[]) {
  for (const name of names) {
    for (const division of bangladeshDivisions) {
      const district = normalizeBangladeshDistrict(name, division);
      if (district) return { division, district };
    }
  }
  return null;
}

/** The saved address in the form. An older one has a city, no district. */
export function addressDraft(saved: SavedAddress | null): AddressDraft {
  const listed = saved && !saved.district ? listedDistrict([saved.city]) : null;
  return {
    division: saved?.division ?? listed?.division ?? "",
    district: saved?.district ?? listed?.district ?? "",
    upazila: saved?.upazila ?? "",
    area: saved?.area ?? "",
    address: saved?.address ?? "",
    postalCode: saved?.postalCode ?? "",
    lat: saved?.lat ?? "",
    lng: saved?.lng ?? "",
  };
}

export function isSameAddress(a: AddressDraft, b: AddressDraft) {
  return (Object.keys(a) as Array<keyof AddressDraft>).every(
    (field) => a[field].trim() === b[field].trim(),
  );
}

/** What is still missing before the address can be saved. */
export function addressErrors(draft: AddressDraft): AddressErrors {
  const errors: AddressErrors = {};
  if (!draft.division) errors.division = "Choose a division";
  if (!draft.district) errors.district = "Choose a district";
  if (!draft.upazila) errors.upazila = "Choose an upazila or thana";
  if (!draft.area) errors.area = "Choose an area";
  if (draft.address.trim().length < 5) {
    errors.address = "Enter the full address";
  }
  return errors;
}

/** The address text of a map pin or a searched place. */
export function pinAddressText(found: ResolvedAddress) {
  return (
    found.fullAddress ||
    [found.road, found.area, found.district].filter(Boolean).join(", ") ||
    found.displayName.split(",").slice(0, 3).join(",")
  );
}

/**
 * The form after the map found an address. `keepText` leaves what the buyer
 * typed themselves; a dropdown only changes when the map knows its value.
 */
export function addressAtPin(
  draft: AddressDraft,
  found: ResolvedAddress,
  keepText: boolean,
): AddressDraft {
  const division = normalizeBangladeshDivision(found.state);
  const listed = division
    ? {
        division,
        district:
          normalizeBangladeshDistrict(found.district, division) ||
          normalizeBangladeshDistrict(found.city, division),
      }
    : listedDistrict([found.district, found.city]);
  const next = applyMapLocation(
    {
      shopAddress: draft.address,
      area: draft.area,
      thana: draft.upazila,
      district: draft.district,
      division: draft.division,
      postCode: draft.postalCode,
      latitude: 0,
      longitude: 0,
    },
    {
      address: pinAddressText(found),
      addressBn: "",
      division: listed?.division ?? "",
      district: listed?.district ?? "",
      area: found.area,
      thana: found.thana,
      postCode: found.postalCode,
      latitude: 0,
      longitude: 0,
    },
  );
  return {
    ...draft,
    address: keepText ? draft.address : next.shopAddress,
    division: next.division,
    district: next.district,
    upazila: next.thana,
    area: next.area,
    postalCode: next.postCode,
  };
}

/** One line a delivery man can follow: the text plus the places it leaves out. */
export function fullAddressText(
  saved: Pick<
    SavedAddress,
    "address" | "area" | "upazila" | "district" | "city"
  >,
) {
  let text = saved.address.trim();
  for (const place of [
    saved.area,
    saved.upazila,
    saved.district ?? saved.city,
  ]) {
    const name = place?.trim();
    if (name && !text.toLowerCase().includes(name.toLowerCase())) {
      text = `${text}, ${name}`;
    }
  }
  return text;
}
