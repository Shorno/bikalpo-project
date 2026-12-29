import assert from "node:assert/strict";
import test from "node:test";
import {
  addressAtPin,
  addressDraft,
  addressErrors,
  fullAddressText,
  isSameAddress,
} from "./profile-address";

const older = {
  address: "House 5, Road 3",
  city: "Dhaka",
  division: null,
  district: null,
  upazila: null,
  area: "Mirpur 10",
  postalCode: null,
  lat: null,
  lng: null,
};
const pin = {
  displayName: "Begum Rokeya Avenue, Mirpur, Dhaka, Bangladesh",
  road: "Begum Rokeya Avenue",
  area: "Mirpur",
  city: "Dhaka",
  postalCode: "1216",
  district: "Dhaka District",
  state: "Dhaka Division",
};

test("an older address shows the division and district of its city", () => {
  const draft = addressDraft(older);
  assert.equal(draft.division, "Dhaka");
  assert.equal(draft.district, "Dhaka");
  assert.equal(draft.upazila, "");
  assert.ok(isSameAddress(draft, addressDraft(older)));
  assert.deepEqual(Object.keys(addressErrors(draft)), ["upazila"]);
});

test("a city that is no district leaves the dropdowns empty", () => {
  assert.equal(addressDraft({ ...older, city: "Uttara" }).division, "");
});

test("the pin fills the dropdowns and an untouched address", () => {
  const next = addressAtPin(addressDraft(null), pin, false);
  assert.equal(next.division, "Dhaka");
  assert.equal(next.district, "Dhaka");
  assert.equal(next.area, "Mirpur");
  assert.equal(next.postalCode, "1216");
  assert.match(next.address, /^Begum Rokeya Avenue/);
});

test("the pin keeps an address the buyer typed", () => {
  const draft = { ...addressDraft(null), address: "House 5, Road 3" };
  assert.equal(addressAtPin(draft, pin, true).address, "House 5, Road 3");
});

test("a searched place without a division finds it from its city", () => {
  const place = { ...pin, district: "", state: "", city: "Chittagong" };
  const next = addressAtPin(addressDraft(null), place, false);
  assert.equal(next.division, "Chattogram");
  assert.equal(next.district, "Chattogram");
});

test("the checkout address names each place once", () => {
  assert.equal(fullAddressText(older), "House 5, Road 3, Mirpur 10, Dhaka");
  assert.equal(
    fullAddressText({
      ...older,
      address: "House 5, Mirpur 10, Dhaka",
      upazila: "Mirpur",
      district: "Dhaka",
    }),
    "House 5, Mirpur 10, Dhaka",
  );
});
