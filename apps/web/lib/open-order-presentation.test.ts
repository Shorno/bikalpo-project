import { describe, expect, test } from "bun:test";
import { getOpenOrderSteps, withOffersStep } from "./open-order-presentation";

const createdAt = "2026-12-30T10:00:00.000Z";
const offerDeadline = "2026-12-30T10:02:00.000Z";
const view = (
  stage: Parameters<typeof getOpenOrderSteps>[0]["stage"],
  cancelledAt?: string,
) =>
  getOpenOrderSteps({ stage, createdAt, offerDeadline, cancelledAt }).map(
    (step) => `${step.label}${step.completed ? " ✓" : ""}`,
  );

describe("open order steps", () => {
  test("a live request shows the way to delivery", () => {
    expect(view("collecting_offers")).toEqual([
      "Order placed ✓",
      "Shop offers",
      "Choose a shop",
      "Preparing",
      "Delivered",
    ]);
    expect(view("selecting_offer")[1]).toBe("Shop offers ✓");
  });

  test("a closed request stops at what happened to it", () => {
    expect(view("no_offers", offerDeadline)).toEqual([
      "Order placed ✓",
      "No offers ✓",
    ]);
    expect(view("expired", "2026-12-30T10:07:00.000Z")).toEqual([
      "Order placed ✓",
      "Shop offers ✓",
      "Expired ✓",
    ]);
  });

  test("a cancelled request shows offers only when they had come in", () => {
    expect(view("cancelled", "2026-12-30T10:01:00.000Z")).toHaveLength(2);
    expect(view("cancelled", "2026-12-30T10:03:00.000Z")).toHaveLength(3);
  });

  test("an accepted request adds the offers to the normal steps", () => {
    const steps = ["placed", "confirmed"].map((key) => ({
      key,
      label: key,
      completed: true,
      date: createdAt,
    }));
    expect(
      withOffersStep(steps, offerDeadline).map((step) => step.key),
    ).toEqual(["placed", "offers", "confirmed"]);
  });
});
