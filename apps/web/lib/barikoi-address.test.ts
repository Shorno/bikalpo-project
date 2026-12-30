import assert from "node:assert/strict";
import test from "node:test";
import { barikoiPinAddress } from "./barikoi-address";
import { addressAtPin, addressDraft } from "./profile-address";

const mohakhali = {
  address: "House 48, Wireless Gate, Mohakhali, Dhaka",
  area: "Mohakhali",
  city: "Dhaka",
  district: "Dhaka",
  division: "Dhaka",
  thana: "Banani",
  postCode: "1212",
};

test("a complete address stays as it is", () => {
  assert.equal(barikoiPinAddress(mohakhali).fullAddress, mohakhali.address);
});

test("a missing city is added, a named area is not repeated", () => {
  const found = barikoiPinAddress({
    ...mohakhali,
    address: "mirpur-10 golochokkor",
    area: "Mirpur",
  });
  assert.equal(found.fullAddress, "mirpur-10 golochokkor, Dhaka");
});

test("the pin fills thana and postal code on the profile", () => {
  const next = addressAtPin(
    addressDraft(null),
    barikoiPinAddress(mohakhali),
    false,
  );
  assert.equal(next.division, "Dhaka");
  assert.equal(next.upazila, "Banani");
  assert.equal(next.area, "Mohakhali");
  assert.equal(next.postalCode, "1212");
  assert.equal(next.address, mohakhali.address);
});
