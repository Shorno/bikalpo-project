import assert from "node:assert/strict";
import test from "node:test";
import { applyMapLocation } from "./business-map-location";

const saved = {
  shopAddress: "Road 10, Mirpur",
  area: "Block C",
  thana: "Mirpur",
  district: "Dhaka",
  division: "Dhaka",
  postCode: "1216",
  latitude: 23.8,
  longitude: 90.36,
};
const found = {
  address: "",
  addressBn: "",
  area: "",
  thana: "",
  district: "",
  division: "",
  postCode: "",
  latitude: 23.81,
  longitude: 90.37,
};
const pin = { latitude: 23.81, longitude: 90.37 };

test("a lookup that finds nothing moves the pin and keeps the address", () => {
  assert.deepEqual(applyMapLocation(saved, found), { ...saved, ...pin });
});

test("a lookup without a thana keeps the saved one in the same district", () => {
  const result = applyMapLocation(saved, {
    ...found,
    address: "Mirpur 10",
    district: "Dhaka",
    division: "Dhaka",
  });
  assert.deepEqual(result, { ...saved, ...pin, shopAddress: "Mirpur 10" });
});

test("a place in another district replaces the whole address", () => {
  const result = applyMapLocation(saved, {
    ...found,
    address: "Kali Bari, Comilla",
    district: "Comilla",
    division: "Chittagong Division",
  });
  assert.deepEqual(result, {
    shopAddress: "Kali Bari, Comilla",
    division: "Chattogram",
    district: "Cumilla",
    thana: "",
    area: "",
    postCode: "",
    ...pin,
  });
});

test("another thana drops the old area", () => {
  const result = applyMapLocation(saved, {
    ...found,
    thana: "Pallabi",
    district: "Dhaka",
    division: "Dhaka",
  });
  assert.equal(result.thana, "Pallabi");
  assert.equal(result.area, "");
});

test("a missing thana is taken from the only one that has the area", () => {
  const result = applyMapLocation(
    { ...saved, thana: "Banshal", area: "Bangshal" },
    { ...found, area: "Mirpur", district: "Dhaka", division: "Dhaka" },
  );
  assert.equal(result.thana, "Mirpur Model");
  assert.equal(result.area, "Mirpur");
});

test("a new area with an unknown thana asks for the thana again", () => {
  const result = applyMapLocation(saved, {
    ...found,
    area: "Somewhere New",
    district: "Dhaka",
    division: "Dhaka",
  });
  assert.equal(result.thana, "");
  assert.equal(result.area, "Somewhere New");
});
