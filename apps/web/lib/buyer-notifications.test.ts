import assert from "node:assert/strict";
import test from "node:test";
import {
  buyerNotificationHref,
  buyerNotificationTitle,
} from "./buyer-notifications";

const orderNumber = "ORD-261230-00001";

test("names the shop that did it", () => {
  assert.equal(
    buyerNotificationTitle({
      type: "order_accepted",
      orderNumber,
      shopName: "Mirpur Bazar Store",
    }),
    "Mirpur Bazar Store accepted ORD-261230-00001",
  );
  assert.equal(
    buyerNotificationTitle({
      type: "order_rejected",
      orderNumber,
      shopName: null,
    }),
    "The shop rejected ORD-261230-00001",
  );
});

test("opens the open order until a shop has it", () => {
  assert.equal(
    buyerNotificationHref({ isOpenRequest: true, orderId: 7, orderNumber }),
    "/account/open-orders/7",
  );
  assert.equal(
    buyerNotificationHref({ isOpenRequest: false, orderId: 7, orderNumber }),
    `/account/orders/${orderNumber}`,
  );
});
