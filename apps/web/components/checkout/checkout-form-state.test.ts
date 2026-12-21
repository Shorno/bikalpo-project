import assert from "node:assert/strict";
import test from "node:test";
import {
  type CheckoutFormValue,
  checkoutPayment,
  checkoutProblem,
} from "./checkout-form-state";

const form: CheckoutFormValue = {
  name: "Mrs Rahima",
  phone: "01851151827",
  address: "House 4, Road 2",
  note: "",
  lat: "",
  lng: "",
  city: "",
  area: "",
  postalCode: "",
  plan: "cod",
  channel: "bank",
  reference: " TX-1 ",
};

test("Pay now sends the picked channel and the buyer's reference", () => {
  assert.deepEqual(checkoutPayment({ ...form, plan: "pay_now" }), {
    paymentPlan: "pay_now",
    paymentMethod: "bank_transfer",
    paymentReference: "TX-1",
  });
});

test("COD and Pay later take no channel or reference", () => {
  assert.deepEqual(checkoutPayment(form), {
    paymentPlan: "pay_later",
    paymentMethod: "cash_on_delivery",
    paymentReference: undefined,
  });
  assert.equal(
    checkoutPayment({ ...form, plan: "pay_later" }).paymentMethod,
    null,
  );
});

test("an address is needed only for delivery, a pin only for open orders", () => {
  const noAddress = { ...form, address: "" };
  assert.equal(
    checkoutProblem(noAddress, { delivery: true }),
    "Enter your street address",
  );
  assert.equal(checkoutProblem(noAddress, { delivery: false }), null);
  assert.equal(
    checkoutProblem(form, { delivery: true, needsPin: true }),
    "Set your location on the map",
  );
});
