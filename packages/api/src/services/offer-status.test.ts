import { expect, test } from "bun:test";

import { offerStatus } from "./offer-status";

const now = new Date("2026-12-23T12:00:00Z").getTime();
const offer = {
  status: "active",
  startDate: new Date("2026-12-15T00:00:00Z"),
  endDate: new Date("2026-12-31T00:00:00Z"),
  maximumLimit: 2 as number | null,
};

test("a running offer reaches its limit on the last use", () => {
  expect(offerStatus(offer, 1, now)).toBe("active");
  expect(offerStatus(offer, 2, now)).toBe("limit_reached");
});

test("raising or removing the limit runs it again", () => {
  expect(offerStatus({ ...offer, maximumLimit: 3 }, 2, now)).toBe("active");
  expect(offerStatus({ ...offer, maximumLimit: null }, 99, now)).toBe("active");
});

test("draft, expired and scheduled come before the limit", () => {
  expect(offerStatus({ ...offer, status: "draft" }, 2, now)).toBe("draft");
  expect(offerStatus({ ...offer, endDate: new Date(now) }, 2, now)).toBe(
    "expired",
  );
  expect(
    offerStatus({ ...offer, startDate: new Date(now + 1) }, 2, now),
  ).toBe("scheduled");
});
