import {
  normalizeBangladeshDistrict,
  normalizeBangladeshDivision,
} from "@/constants/bangladesh-locations";
import {
  areasForUpazila,
  upazilasForDistrict,
} from "@/constants/property-location-options";
import type { LocationData } from "@/constants/seller-registration";

export interface BusinessLocationFields {
  shopAddress: string;
  area: string;
  thana: string;
  district: string;
  division: string;
  postCode: string;
  latitude: number;
  longitude: number;
}

/** The listed thana an area belongs to, when only one can be meant. */
function thanaOfArea(division: string, district: string, area: string) {
  const isArea = (name: string) => name.toLowerCase() === area.toLowerCase();
  const thanas = upazilasForDistrict(division, district);
  const named = thanas.find(isArea);
  if (named) return named;
  const holding = thanas.filter((thana) =>
    areasForUpazila(division, district, thana).some(isArea),
  );
  return holding.length === 1 ? holding[0] : "";
}

/**
 * The business address after the map pin moved. The pin always moves; a field
 * changes only when the address lookup found a value for it, so an incomplete
 * lookup never empties what the retailer saved.
 */
export function applyMapLocation(
  current: BusinessLocationFields,
  found: LocationData,
): BusinessLocationFields {
  const pin = { latitude: found.latitude, longitude: found.longitude };
  const division = normalizeBangladeshDivision(found.division);
  const district = normalizeBangladeshDistrict(found.district, division);
  const shopAddress = found.address.trim() || current.shopAddress;

  if (!division || !district) return { ...current, ...pin, shopAddress };

  const sameDistrict =
    division === current.division && district === current.district;
  const area = found.area.trim();
  const keepsThana = sameDistrict && (!area || area === current.area);
  const thana =
    found.thana?.trim() ||
    thanaOfArea(division, district, area) ||
    (keepsThana ? current.thana : "");
  const sameThana = sameDistrict && thana === current.thana;
  return {
    ...pin,
    shopAddress,
    division,
    district,
    thana,
    area: area || (sameThana ? current.area : ""),
    postCode: found.postCode.trim() || (sameThana ? current.postCode : ""),
  };
}
