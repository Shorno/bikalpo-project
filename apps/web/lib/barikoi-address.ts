import type { ResolvedAddress } from "@/components/shared/address-picker";

type BarikoiAddress = {
  address: string;
  area: string;
  city: string;
  district: string;
  division: string;
  thana: string;
  postCode: string;
};

/**
 * Barikoi's answer for a map pin. A known place can come without its area and
 * city ("mirpur-10 golochokkor"), so those are added when they are missing.
 */
export function barikoiPinAddress(place: BarikoiAddress): ResolvedAddress {
  let text = place.address;
  for (const name of [place.area, place.city]) {
    if (name && !text.toLowerCase().includes(name.toLowerCase())) {
      text = text ? `${text}, ${name}` : name;
    }
  }
  return {
    fullAddress: text,
    displayName: text,
    road: "",
    area: place.area,
    thana: place.thana,
    city: place.city,
    postalCode: place.postCode,
    district: place.district,
    state: place.division,
  };
}
