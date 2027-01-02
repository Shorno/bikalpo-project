import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

const runDatabaseIntegration = process.env.RUN_RETAILER_ORDER_DB_TEST === "1";

type ProcedureLike = {
  "~orpc": {
    handler(args: { context: unknown; input: unknown }): Promise<unknown>;
  };
};

async function invokeProcedure<Result>(
  procedure: unknown,
  context: unknown,
  input: unknown,
) {
  return (procedure as ProcedureLike)["~orpc"].handler({
    context,
    input,
  }) as Promise<Result>;
}

test(
    "batches two retailer invoices through the shared owner-scoped delivery flow",
  { skip: !runDatabaseIntegration, timeout: 60_000 },
  async () => {
        const [
            { db },
            schema,
            drizzle,
            customerModule,
            shopOwnerModule,
            deliverymanModule,
            stockModule,
        ] = await Promise.all([
        import("@bikalpo-project/db"),
        import("@bikalpo-project/db/schema"),
        import("drizzle-orm"),
        import("../customer"),
        import("../shop-owner"),
        import("../deliveryman"),
        import("./retailer-order-stock"),
      ]);
    const {
      cart,
      cartItem,
      category,
      deliveryGroup,
      deliveryGroupInvoice,
      emptyPack,
      emptyPackMovement,
      emptyPackStock,
      inventory,
      invoice,
      order,
      orderItem,
      product,
      productVariant,
      user,
    } = schema;
    const { and, eq, inArray } = drizzle;
    const { customerRouter } = customerModule;
    const { shopOwnerRouter } = shopOwnerModule;
    const { deliverymanRouter } = deliverymanModule;
    const { customerPagesRouter } = await import("../customer-pages");
    const { balanceSheetRouter } = await import("../balance-sheet");
    const { financialOverviewRouter } = await import(
      "../financial-overview"
    );
    const { ownerReportsRouter } = await import("../owner-reports");
    const { profitLossRouter } = await import("../profit-loss");
    const {
      createRetailerOrderStockWriter,
      deductRetailerOrderStock,
      RetailerOrderStockError,
    } = stockModule;

    const suffix = randomUUID();
    /** The code on the customer's order page. */
    const codeOf = async (invoiceId: number) =>
      (
        await db.query.invoice.findFirst({ where: eq(invoice.id, invoiceId) })
      )?.completionOtp;
    const consumerId = `retailer-flow-consumer-${suffix}`;
        const secondConsumerId = `retailer-flow-consumer-2-${suffix}`;
    const pickupConsumerId = `retailer-flow-pickup-consumer-${suffix}`;
    const shopId = `retailer-flow-shop-${suffix}`;
        const otherShopId = `retailer-flow-other-shop-${suffix}`;
    const productSlug = `retailer-flow-product-${suffix}`;
    const riderId = `retailer-flow-rider-${suffix}`;
        const otherRiderId = `retailer-flow-other-rider-${suffix}`;
    const rollbackOrderNumber = `TEST-ROLLBACK-${suffix}`;
    let productId: number | null = null;
    let inventoryId: number | null = null;

    const consumerContext = {
      session: { user: { id: consumerId, role: "consumer" } },
    };
        const secondConsumerContext = {
            session: { user: { id: secondConsumerId, role: "consumer" } },
        };
    const pickupConsumerContext = {
      session: { user: { id: pickupConsumerId, role: "consumer" } },
    };
    const shopContext = {
      session: { user: { id: shopId, role: "shop_owner" } },
    };
        const otherShopContext = {
            session: { user: { id: otherShopId, role: "shop_owner" } },
        };
    const shippingInfo = {
      name: "Retailer Flow Test",
      phone: "01700000000",
      address: "Integration test address",
      city: "Dhaka",
    };

    try {
            const [categoryRow] = await db
                .select({ id: category.id })
                .from(category)
                .limit(1);
      assert.ok(categoryRow, "A category fixture is required");

      await db.insert(user).values([
        {
          id: consumerId,
          name: "Retailer Flow Consumer",
          email: `${consumerId}@example.test`,
          role: "consumer",
        },
                {
                    id: secondConsumerId,
                    name: "Second Retailer Flow Consumer",
                    email: `${secondConsumerId}@example.test`,
                    role: "consumer",
                },
        {
          id: pickupConsumerId,
          name: "Pickup Retailer Flow Consumer",
          email: `${pickupConsumerId}@example.test`,
          role: "consumer",
        },
        {
          id: shopId,
          name: "Retailer Flow Shop",
          email: `${shopId}@example.test`,
          role: "shop_owner",
          isSeller: true,
          sellerStatus: "approved",
          shopName: "Retailer Flow Shop",
          shopSlug: `retailer-flow-shop-${suffix}`,
          shopAddress: "12 Pickup Road, Dhaka",
        },
                {
                    id: otherShopId,
                    name: "Other Retailer Flow Shop",
                    email: `${otherShopId}@example.test`,
                    role: "shop_owner",
                    shopName: "Other Retailer Flow Shop",
                },
      ]);

      const [productRow] = await db
        .insert(product)
        .values({
          name: "Retailer Flow Product",
          slug: productSlug,
          categoryId: categoryRow.id,
          size: "1 unit",
          price: "90.00",
          image: "/placeholder.svg",
          inStock: false,
          status: "active",
          visibility: "public",
          isReturnablePack: true,
          creatorSource: "shop",
          createdById: shopId,
        })
        .returning({ id: product.id });
      assert.ok(productRow);
      const testProductId = productRow.id;
      productId = testProductId;

      const [variantRow] = await db
        .insert(productVariant)
        .values({
          productId: testProductId,
          unitLabel: "Unit",
          quantitySelectorLabel: "1 unit",
          packagingType: "unit",
          weightKg: "1.00",
          price: "90.00",
          variantType: "retail",
          orderType: "b2c",
          visibilityRole: "consumer",
          stockSource: "shop",
          orderMin: "1.00",
          orderMax: "2.00",
          orderIncrement: "1.00",
          isActive: true,
          exchangeEnabled: true,
          exchangeCreditAmount: "20.00",
        })
        .returning({ id: productVariant.id });
      assert.ok(variantRow);
      const testVariantId = variantRow.id;

      const [inventoryRow] = await db
        .insert(inventory)
        .values({
          ownerType: "shop",
          ownerId: shopId,
          variantId: testVariantId,
                    availableQty: "4.00",
          reservedQty: "0.00",
          retailPrice: "100.00",
        })
        .returning({ id: inventory.id });
      assert.ok(inventoryRow);
      const testInventoryId = inventoryRow.id;
      inventoryId = testInventoryId;

      // The order and its first stock mutation must roll back when a later
      // line is no longer sold. Stock itself never refuses an order.
      await assert.rejects(
        db.transaction(async (tx) => {
          const [createdOrder] = await tx
            .insert(order)
            .values({
              orderNumber: rollbackOrderNumber,
              userId: consumerId,
              orderType: "b2c",
              shopId,
              subtotal: "300.00",
              total: "300.00",
              shippingName: shippingInfo.name,
              shippingPhone: shippingInfo.phone,
              shippingAddress: shippingInfo.address,
              shippingCity: shippingInfo.city,
            })
            .returning({ id: order.id });
          assert.ok(createdOrder);
          await tx.insert(orderItem).values({
            orderId: createdOrder.id,
            productId: testProductId,
            variantId: testVariantId,
            productName: "Retailer Flow Product",
            productImage: "/placeholder.svg",
            productSize: "1 unit",
            quantity: 1,
            inventoryQty: "1.00",
            unitPrice: "100.00",
            totalPrice: "100.00",
          });
          await deductRetailerOrderStock(
            createRetailerOrderStockWriter(tx),
            shopId,
            [
              {
                productId: testProductId,
                variantId: testVariantId,
                productName: "first line",
                quantity: 1,
              },
              {
                productId: -1,
                variantId: testVariantId,
                productName: "unsold line",
                quantity: 4,
              },
            ],
          );
        }),
        RetailerOrderStockError,
      );
      assert.equal(
        await db.query.order.findFirst({
          where: eq(order.orderNumber, rollbackOrderNumber),
        }),
        undefined,
      );
      assert.equal(
        (
          await db.query.inventory.findFirst({
            where: eq(inventory.id, testInventoryId),
          })
        )?.availableQty,
                "4.00",
      );

      const addInput = {
        productId: testProductId,
        variantId: testVariantId,
        shopId,
        quantity: 1,
        cylinderSaleMode: "new",
      };
            await invokeProcedure(
                customerRouter.addToCart,
                consumerContext,
                addInput,
            );
      const firstPlacement = await invokeProcedure<{
        order: { id: number };
      }>(customerRouter.placeOrder, consumerContext, {
        shippingInfo,
        paymentMethod: "cash_on_delivery",
      });
      const firstOrder = await db.query.order.findFirst({
        where: eq(order.id, firstPlacement.order.id),
        with: { items: true },
      });
      assert.equal(firstOrder?.shopId, shopId);
      assert.equal(Number(firstOrder?.items[0]?.unitPrice), 100);
      assert.equal(
        (
          await db.query.inventory.findFirst({
            where: eq(inventory.id, testInventoryId),
          })
        )?.availableQty,
                "3.00",
      );

      await invokeProcedure(customerRouter.cancelOrder, consumerContext, {
        orderId: firstPlacement.order.id,
      });
      assert.equal(
        (
          await db.query.inventory.findFirst({
            where: eq(inventory.id, testInventoryId),
          })
        )?.availableQty,
                "4.00",
      );

            await invokeProcedure(
                customerRouter.addToCart,
                consumerContext,
                addInput,
            );
      const secondPlacement = await invokeProcedure<{
        order: { id: number };
      }>(customerRouter.placeOrder, consumerContext, {
        shippingInfo,
        paymentMethod: "cash_on_delivery",
      });
            await invokeProcedure(shopOwnerRouter.cancelIncomingOrder, shopContext, {
                orderId: secondPlacement.order.id,
            });
      assert.equal(
        (
          await db.query.inventory.findFirst({
            where: eq(inventory.id, testInventoryId),
          })
        )?.availableQty,
                "4.00",
      );

            await invokeProcedure(
                customerRouter.addToCart,
                consumerContext,
                addInput,
            );
      const deliveryPlacement = await invokeProcedure<{
        order: { id: number; orderNumber: string };
      }>(customerRouter.placeOrder, consumerContext, {
        shippingInfo,
        paymentMethod: "cash_on_delivery",
      });
      await invokeProcedure(shopOwnerRouter.confirmIncomingOrder, shopContext, {
        orderId: deliveryPlacement.order.id,
      });
      const firstInvoice = await invokeProcedure<{
        invoice: { id: number };
      }>(shopOwnerRouter.createIncomingOrderInvoice, shopContext, {
        orderId: deliveryPlacement.order.id,
      });
      const duplicateInvoice = await invokeProcedure<{
        invoice: { id: number };
      }>(shopOwnerRouter.createIncomingOrderInvoice, shopContext, {
        orderId: deliveryPlacement.order.id,
      });
      assert.equal(duplicateInvoice.invoice.id, firstInvoice.invoice.id);

            await invokeProcedure(
                customerRouter.addToCart,
                secondConsumerContext,
                addInput,
            );
            const secondDeliveryPlacement = await invokeProcedure<{
                order: { id: number; orderNumber: string };
            }>(customerRouter.placeOrder, secondConsumerContext, {
                shippingInfo: { ...shippingInfo, name: "Second Delivery Recipient" },
                paymentMethod: "cash_on_delivery",
            });
            await invokeProcedure(shopOwnerRouter.approveIncomingOrder, shopContext, {
                orderId: secondDeliveryPlacement.order.id,
            });
            const secondInvoice = await invokeProcedure<{
                invoice: { id: number };
            }>(shopOwnerRouter.createIncomingOrderInvoice, shopContext, {
                orderId: secondDeliveryPlacement.order.id,
            });

      const createdGroup = await invokeProcedure<{
        group: {
          id: number;
          status: string;
          deliverymanId: string | null;
        };
            }>(deliverymanRouter.createGroup, shopContext, {
        groupName: `Test delivery ${suffix}`,
                invoiceIds: [firstInvoice.invoice.id, secondInvoice.invoice.id],
        vehicleType: "bike",
      });
      assert.equal(createdGroup.group.status, "pending_assignment");
      assert.equal(createdGroup.group.deliverymanId, null);
      let deliveryOrder = await db.query.order.findFirst({
        where: eq(order.id, deliveryPlacement.order.id),
      });
      assert.equal(deliveryOrder?.status, "invoiced");
      assert.equal(deliveryOrder?.shippedAt, null);

      await db.insert(user).values({
        id: riderId,
        name: "Retailer Flow Rider",
        email: `${riderId}@example.test`,
        role: "deliveryman",
        shopId,
      });
            await db.insert(user).values({
                id: otherRiderId,
                name: "Other Store Rider",
                email: `${otherRiderId}@example.test`,
                role: "deliveryman",
                shopId: otherShopId,
            });
            await assert.rejects(
                invokeProcedure(deliverymanRouter.getGroupById, otherShopContext, {
                    id: createdGroup.group.id,
                }),
      );
            await assert.rejects(
                invokeProcedure(deliverymanRouter.assignDeliveryman, shopContext, {
                    groupId: createdGroup.group.id,
                    deliverymanId: otherRiderId,
                }),
            );
            await invokeProcedure(deliverymanRouter.assignDeliveryman, shopContext, {
                groupId: createdGroup.group.id,
                deliverymanId: riderId,
            });
      deliveryOrder = await db.query.order.findFirst({
        where: eq(order.id, deliveryPlacement.order.id),
      });
      assert.equal(deliveryOrder?.status, "invoiced");
      assert.equal(deliveryOrder?.shippedAt, null);

      const riderContext = {
        session: {
          user: { id: riderId, role: "deliveryman", shopId },
        },
      };
            await assert.rejects(
                invokeProcedure(
                    deliverymanRouter.getMyGroupById,
                    {
                        session: {
                            user: {
                                id: otherRiderId,
                                role: "deliveryman",
                                shopId: otherShopId,
                            },
                        },
                    },
                    { id: createdGroup.group.id },
                ),
            );
      await invokeProcedure(deliverymanRouter.startDelivery, riderContext, {
        id: createdGroup.group.id,
      });
      deliveryOrder = await db.query.order.findFirst({
        where: eq(order.id, deliveryPlacement.order.id),
      });
      assert.equal(deliveryOrder?.status, "processing");
      assert.ok(deliveryOrder?.shippedAt);

            const secondDeliveryOrder = await db.query.order.findFirst({
                where: eq(order.id, secondDeliveryPlacement.order.id),
            });
            assert.equal(secondDeliveryOrder?.status, "processing");
            assert.ok(secondDeliveryOrder?.shippedAt);

            const activeLinks = await db.query.deliveryGroupInvoice.findMany({
        where: eq(deliveryGroupInvoice.groupId, createdGroup.group.id),
      });
            assert.equal(activeLinks.length, 2);
            const activeLink = activeLinks[0];
      assert.ok(activeLink?.deliveryOtp);
      assert.equal(activeLink.deliveryOtp, await codeOf(activeLink.invoiceId));
      await assert.rejects(
        invokeProcedure(deliverymanRouter.markDelivered, riderContext, {
          deliveryInvoiceId: activeLink.id,
          deliveryOtp: "0000",
          paymentMethod: "cash",
          amountCollected: 100,
        }),
      );
      assert.equal(
        (
          await db.query.deliveryGroupInvoice.findFirst({
            where: eq(deliveryGroupInvoice.id, activeLink.id),
          })
        )?.status,
        "pending",
      );

      await invokeProcedure(deliverymanRouter.markDelivered, riderContext, {
        deliveryInvoiceId: activeLink.id,
        deliveryOtp: activeLink.deliveryOtp,
        paymentMethod: "cash",
        amountCollected: 100,
      });
            const secondActiveLink = activeLinks[1];
            assert.ok(secondActiveLink?.deliveryOtp);
            await invokeProcedure(deliverymanRouter.markDelivered, riderContext, {
                deliveryInvoiceId: secondActiveLink.id,
                deliveryOtp: secondActiveLink.deliveryOtp,
                paymentMethod: "cash",
                amountCollected: 100,
            });
      deliveryOrder = await db.query.order.findFirst({
        where: eq(order.id, deliveryPlacement.order.id),
      });
      assert.equal(deliveryOrder?.status, "delivered");
      assert.equal(deliveryOrder?.paymentStatus, "paid");
      assert.ok(deliveryOrder?.deliveredAt);
      assert.ok(deliveryOrder?.receivedAt);

      const customerOrder = await invokeProcedure<{
        journey: { phase: string; delivery: { otp: string | null } };
      }>(customerRouter.getOrderByNumber, consumerContext, {
        orderNumber: deliveryPlacement.order.orderNumber,
      });
      assert.equal(customerOrder.journey.phase, "delivered");
      assert.equal(customerOrder.journey.delivery.otp, null);
      assert.equal(
          (
          await db.query.inventory.findFirst({
            where: eq(inventory.id, testInventoryId),
          })
        )?.availableQty,
        "2.00",
      );

      await invokeProcedure(
        customerRouter.addToCart,
        pickupConsumerContext,
        addInput,
      );
      const pickupPlacement = await invokeProcedure<{
        order: { id: number; orderNumber: string };
      }>(customerRouter.placeOrder, pickupConsumerContext, {
        shippingInfo: {
          ...shippingInfo,
          name: "Pickup Recipient",
        },
        paymentMethod: "cash_on_delivery",
      });
      await invokeProcedure(shopOwnerRouter.confirmIncomingOrder, shopContext, {
        orderId: pickupPlacement.order.id,
      });
      const pickupInvoice = await invokeProcedure<{
        invoice: {
          id: number;
          fulfillmentMode: string | null;
          deliveryCharge: string;
          grandTotal: string;
        };
        completionOtp: string | null;
      }>(shopOwnerRouter.createIncomingOrderInvoice, shopContext, {
        orderId: pickupPlacement.order.id,
        fulfillmentMode: "self_pickup",
      });
      assert.equal(pickupInvoice.invoice.fulfillmentMode, "self_pickup");
      assert.equal(pickupInvoice.invoice.deliveryCharge, "0.00");
      // The shop is never told the code; the customer has it.
      assert.equal(pickupInvoice.completionOtp, null);
      const pickupOtp = await codeOf(pickupInvoice.invoice.id);
      assert.equal(pickupOtp?.length, 4);
      assert.ok(pickupOtp);
      assert.equal(
        (
          await db.query.deliveryGroupInvoice.findMany({
            where: eq(deliveryGroupInvoice.invoiceId, pickupInvoice.invoice.id),
          })
        ).length,
        0,
      );
      const pickupConsumerOrder = await invokeProcedure<{
        journey: {
          phase: string;
          fulfillmentMode: string | null;
          delivery: { status: string | null; otp: string | null };
          pickupLocation: { address: string } | null;
        };
      }>(customerRouter.getOrderByNumber, pickupConsumerContext, {
        orderNumber: pickupPlacement.order.orderNumber,
      });
      assert.equal(pickupConsumerOrder.journey.phase, "out_for_delivery");
      assert.equal(pickupConsumerOrder.journey.fulfillmentMode, "self_pickup");
      assert.equal(
        pickupConsumerOrder.journey.delivery.status,
        "ready_for_pickup",
      );
      assert.equal(
        pickupConsumerOrder.journey.delivery.otp,
        pickupOtp,
      );
      assert.equal(
        pickupConsumerOrder.journey.pickupLocation?.address,
        "12 Pickup Road, Dhaka",
      );
      await assert.rejects(
        invokeProcedure(shopOwnerRouter.verifyIncomingSelfPickup, shopContext, {
          invoiceId: pickupInvoice.invoice.id,
          otp: "0000",
        }),
      );
      const pendingPickupInvoice = await db.query.invoice.findFirst({
        where: eq(invoice.id, pickupInvoice.invoice.id),
      });
      assert.equal(pendingPickupInvoice?.deliveryStatus, "pending");
      assert.equal(pendingPickupInvoice?.paymentStatus, "unpaid");
      await invokeProcedure(shopOwnerRouter.verifyIncomingSelfPickup, shopContext, {
        invoiceId: pickupInvoice.invoice.id,
        otp: pickupOtp,
      });
      const completedPickupInvoice = await db.query.invoice.findFirst({
        where: eq(invoice.id, pickupInvoice.invoice.id),
      });
      assert.equal(completedPickupInvoice?.deliveryStatus, "delivered");
      // Due until the shop records the payment.
      assert.equal(completedPickupInvoice?.paymentStatus, "unpaid");
      const completedPickupOrder = await db.query.order.findFirst({
        where: eq(order.id, pickupPlacement.order.id),
      });
      assert.notEqual(completedPickupOrder?.paymentStatus, "paid");
      assert.equal(completedPickupOrder?.status, "delivered");
      assert.ok(completedPickupOrder?.receivedAt);
      const completedPickupJourney = await invokeProcedure<{
        journey: {
          phase: string;
          delivery: { otp: string | null };
        };
      }>(customerRouter.getOrderByNumber, pickupConsumerContext, {
        orderNumber: pickupPlacement.order.orderNumber,
      });
      assert.equal(completedPickupJourney.journey.phase, "delivered");
      assert.equal(completedPickupJourney.journey.delivery.otp, null);

      await invokeProcedure(customerRouter.addToCart, pickupConsumerContext, {
        ...addInput,
        cylinderSaleMode: "exchange",
      });
      const exchangePlacement = await invokeProcedure<{
        order: { id: number };
      }>(customerRouter.placeOrder, pickupConsumerContext, {
        shippingInfo: { ...shippingInfo, name: "Exchange Recipient" },
        paymentMethod: "cash_on_delivery",
      });
      const exchangeOrder = await db.query.order.findFirst({
        where: eq(order.id, exchangePlacement.order.id),
        with: { items: true },
      });
      const exchangeOrderItem = exchangeOrder?.items[0];
      assert.equal(exchangeOrderItem?.cylinderSaleMode, "exchange");
      assert.equal(Number(exchangeOrderItem?.newUnitPrice), 100);
      assert.equal(Number(exchangeOrderItem?.exchangeCreditAmount), 20);
      assert.equal(Number(exchangeOrderItem?.unitPrice), 80);
      assert.equal(exchangeOrderItem?.expectedEmptyPackQty, 1);
      assert.equal(
        (
          await db.query.inventory.findFirst({
            where: eq(inventory.id, testInventoryId),
          })
        )?.reservedQty,
        "1.00",
      );

      await invokeProcedure(shopOwnerRouter.confirmIncomingOrder, shopContext, {
        orderId: exchangePlacement.order.id,
      });
      const exchangeInvoice = await invokeProcedure<{
        invoice: { id: number };
        completionOtp: string;
      }>(shopOwnerRouter.createIncomingOrderInvoice, shopContext, {
        orderId: exchangePlacement.order.id,
        fulfillmentMode: "self_pickup",
      });
      await invokeProcedure(
        shopOwnerRouter.verifyIncomingSelfPickup,
        shopContext,
        {
          invoiceId: exchangeInvoice.invoice.id,
          otp: await codeOf(exchangeInvoice.invoice.id),
          acceptedReturns: [
            { orderItemId: exchangeOrderItem!.id, quantity: 1 },
          ],
        },
      );
      const collectedPack = await db.query.emptyPack.findFirst({
        where: and(
          eq(emptyPack.invoiceId, exchangeInvoice.invoice.id),
          eq(emptyPack.orderItemId, exchangeOrderItem!.id),
        ),
      });
      assert.equal(collectedPack?.shopId, shopId);
      assert.equal(collectedPack?.quantityCollected, 1);
      assert.equal(collectedPack?.status, "verified");
      assert.deepEqual(
        await db.query.inventory.findFirst({
          where: eq(inventory.id, testInventoryId),
          columns: { availableQty: true, reservedQty: true },
        }),
        { availableQty: "0.00", reservedQty: "0.00" },
      );
      const [creditedEmptyStock] = await db
        .select({ availableQty: emptyPackStock.availableQty })
        .from(emptyPackStock)
        .where(
          and(
            eq(emptyPackStock.ownerType, "shop"),
            eq(emptyPackStock.ownerId, shopId),
            eq(emptyPackStock.variantId, testVariantId),
          ),
        );
      assert.equal(creditedEmptyStock?.availableQty, 1);

      await db
        .update(inventory)
        .set({ availableQty: "1.00", reservedQty: "0.00" })
        .where(eq(inventory.id, testInventoryId));
      await invokeProcedure(customerRouter.addToCart, pickupConsumerContext, {
        ...addInput,
        cylinderSaleMode: "exchange",
      });
      const unpaidEmptyPlacement = await invokeProcedure<{
        order: { id: number };
      }>(customerRouter.placeOrder, pickupConsumerContext, {
        shippingInfo: { ...shippingInfo, name: "Zero-return Exchange" },
        paymentMethod: "cash_on_delivery",
      });
      await invokeProcedure(shopOwnerRouter.confirmIncomingOrder, shopContext, {
        orderId: unpaidEmptyPlacement.order.id,
      });
      const unpaidEmptyInvoice = await invokeProcedure<{
        invoice: { id: number };
        completionOtp: string;
      }>(shopOwnerRouter.createIncomingOrderInvoice, shopContext, {
        orderId: unpaidEmptyPlacement.order.id,
        fulfillmentMode: "self_pickup",
      });
      const unpaidEmptyOrder = await db.query.order.findFirst({
        where: eq(order.id, unpaidEmptyPlacement.order.id),
        with: { items: true },
      });
      await invokeProcedure(
        shopOwnerRouter.verifyIncomingSelfPickup,
        shopContext,
        {
          invoiceId: unpaidEmptyInvoice.invoice.id,
          otp: await codeOf(unpaidEmptyInvoice.invoice.id),
          acceptedReturns: [
            { orderItemId: unpaidEmptyOrder!.items[0]!.id, quantity: 0 },
          ],
          handoffBalancePaid: true,
        },
      );
      // Handed over without the money: only the Handoff Balance is paid.
      const dueInvoice = await db.query.invoice.findFirst({
        where: eq(invoice.id, unpaidEmptyInvoice.invoice.id),
        with: { order: true },
      });
      assert.equal(dueInvoice?.deliveryStatus, "delivered");
      assert.equal(dueInvoice?.paymentStatus, "unpaid");
      assert.ok(Number(dueInvoice?.dueAmount) > 0);
      assert.equal(
        Number(dueInvoice?.paidAmount),
        Number(dueInvoice?.handoffBalance),
      );
      assert.notEqual(dueInvoice?.order.paymentStatus, "paid");
      // Receivable lists who owes it, and agrees with the Balance Sheet.
      type Receivables = {
        customers: Array<{
          key: string;
          due: number;
          bills: Array<{ id: number; due: number }>;
        }>;
        summary: { credit: number; daybook: number; due: number };
      };
      const owed = await invokeProcedure<Receivables>(
        customerPagesRouter.receivables,
        shopContext,
        {},
      );
      const debtor = owed.customers.find(
        (row) => row.key === `user:${pickupConsumerId}`,
      );
      // Its unpaid bills name this invoice and add up to what is owed.
      assert.equal(
        debtor?.bills.find((bill) => bill.id === dueInvoice?.id)?.due,
        Number(dueInvoice?.dueAmount),
      );
      assert.equal(
        debtor?.bills.reduce((sum, bill) => sum + bill.due, 0).toFixed(2),
        debtor?.due.toFixed(2),
      );
      const sheet = await invokeProcedure<{ summary: { receivable: string } }>(
        balanceSheetRouter.getBalanceSheet,
        shopContext,
        { year: new Date().getFullYear(), reportType: "accrual" },
      );
      assert.equal(
        (owed.summary.due + owed.summary.daybook - owed.summary.credit).toFixed(
          2,
        ),
        sheet.summary.receivable,
      );
      // Ten bought for 720 with the delivery, so each one costs 72.
      const [ownSupplier] = await db
        .insert(schema.supplier)
        .values({ addedBy: shopId, name: "Retailer Flow Supplier" })
        .returning({ id: schema.supplier.id });
      assert.ok(ownSupplier);
      const [bill] = await db
        .insert(schema.purchase)
        .values({
          ownerType: "shop",
          purchaseNumber: `TEST-${suffix}`,
          receivedAt: new Date(),
          status: "received",
          subtotal: "700.00",
          supplierId: ownSupplier.id,
          total: "720.00",
          warehouseId: shopId,
        })
        .returning({ id: schema.purchase.id });
      assert.ok(bill);
      await db.insert(schema.purchaseItem).values({
        productName: "Retailer Flow Product",
        purchaseId: bill.id,
        quantity: "10.00",
        quantityUnit: "unit",
        totalCost: "700.00",
        unitCost: "70.00",
        variantId: testVariantId,
      });
      // Goods bought through the Daybook are stock too, not a cost.
      await db.insert(schema.financialLedger).values({
        amount: "250.00",
        description: "Product purchase | Items: Test (Product Purchased)",
        direction: "debit",
        entryType: "purchase_cash",
        ownerId: shopId,
        ownerType: "shop",
        referenceId: 0,
        referenceType: "adjustment",
      });
      // Financial Overview counts income and other expenses as Profit & Loss.
      const year = new Date().getFullYear();
      const overview = await invokeProcedure<{
        income: { total: number; invoices: number };
        expense: { goods: number; other: number };
        net: { total: number };
        trend: Array<{ profit: number | null }>;
      }>(financialOverviewRouter.get, shopContext, { period: "this_year" });
      const statement = await invokeProcedure<{
        revenue: string;
        cogs: string;
        netProfit: string;
        expenses: { total: string };
      }>(profitLossRouter.getMonthlyPnL, shopContext, {
        year,
        startDate: `${year}-01-01`,
        endDate: `${year}-12-31`,
        reportType: "accrual",
      });
      assert.ok(overview.income.invoices > 0);
      assert.equal(overview.income.total.toFixed(2), statement.revenue);
      assert.equal(overview.expense.other.toFixed(2), statement.expenses.total);
      const soldLines = await db
        .select({ quantity: schema.invoiceItem.quantity })
        .from(schema.invoiceItem)
        .innerJoin(invoice, eq(schema.invoiceItem.invoiceId, invoice.id))
        .innerJoin(order, eq(invoice.orderId, order.id))
        .where(
          and(eq(order.shopId, shopId), eq(invoice.deliveryStatus, "delivered")),
        );
      // One Exchange customer brought the empty, worth 20. The other brought
      // none and paid for it, so only one empty came into the stock.
      const soldCost =
        72 * soldLines.reduce((sum, line) => sum + Number(line.quantity), 0) -
        20;
      assert.ok(soldCost > 0);
      assert.equal(statement.cogs, soldCost.toFixed(2));
      assert.equal(overview.expense.goods.toFixed(2), statement.cogs);
      const stockSheet = await invokeProcedure<{
        summary: {
          inventory: string;
          retainedEarnings: string;
          totalAssets: string;
          totalEquity: string;
          totalLiabilities: string;
        };
      }>(balanceSheetRouter.getBalanceSheet, shopContext, {
        year,
        reportType: "accrual",
      });
      assert.equal(
        stockSheet.summary.inventory,
        (720 + 250 - soldCost).toFixed(2),
      );
      assert.equal(stockSheet.summary.retainedEarnings, statement.netProfit);
      assert.equal(
        stockSheet.summary.totalAssets,
        (
          Number(stockSheet.summary.totalLiabilities) +
          Number(stockSheet.summary.totalEquity)
        ).toFixed(2),
      );
      assert.equal(overview.net.total.toFixed(2), statement.netProfit);
      assert.equal(
        overview.trend
          .reduce((sum, point) => sum + (point.profit ?? 0), 0)
          .toFixed(2),
        overview.net.total.toFixed(2),
      );
      // The Sales Report lists the same sales as the income.
      const report = await invokeProcedure<{
        rows: Array<{ net: number }>;
      }>(ownerReportsRouter.sales, shopContext, {
        startDate: `${year}-01-01`,
        endDate: `${year}-12-31`,
      });
      assert.equal(report.rows.length, overview.income.invoices);
      assert.equal(
        report.rows.reduce((sum, row) => sum + row.net, 0).toFixed(2),
        overview.income.total.toFixed(2),
      );
      const [emptyStockAfterZeroReturn] = await db
        .select({ availableQty: emptyPackStock.availableQty })
        .from(emptyPackStock)
        .where(
          and(
            eq(emptyPackStock.ownerType, "shop"),
            eq(emptyPackStock.ownerId, shopId),
            eq(emptyPackStock.variantId, testVariantId),
          ),
        );
      // The second customer brought no empty, so there is still only one.
      assert.equal(emptyStockAfterZeroReturn?.availableQty, 1);

      // Consumer returns after the delivery (client CONSUMER doc, Step 19):
      // the stock, the sale, its cost and the due all go back.
      const { returnsRouter } = await import("../returns");
      const { getOwnerReturnDetail } = await import(
        "../../services/owner-returns"
      );
      const adminContext = { session: { user: { id: shopId, role: "admin" } } };
      const figures = async () => {
        const range = { startDate: `${year}-01-01`, endDate: `${year}-12-31` };
        const [pnl, bs, sales, waiting, top] = await Promise.all([
          invokeProcedure<{ revenue: string; cogs: string; netProfit: string }>(
            profitLossRouter.getMonthlyPnL,
            shopContext,
            { year, ...range, reportType: "accrual" },
          ),
          invokeProcedure<{ summary: Record<string, string> }>(
            balanceSheetRouter.getBalanceSheet,
            shopContext,
            { year, reportType: "accrual" },
          ),
          invokeProcedure<{ rows: Array<{ net: number }> }>(
            ownerReportsRouter.sales,
            shopContext,
            range,
          ),
          invokeProcedure<Receivables>(
            customerPagesRouter.receivables,
            shopContext,
            {},
          ),
          invokeProcedure<{ income: { total: number } }>(
            financialOverviewRouter.get,
            shopContext,
            { period: "this_year" },
          ),
        ]);
        // Every page tells the same story, before and after a return.
        const net = sales.rows.reduce((sum, row) => sum + row.net, 0);
        assert.equal(net.toFixed(2), pnl.revenue);
        assert.equal(top.income.total.toFixed(2), pnl.revenue);
        assert.equal(bs.summary.retainedEarnings, pnl.netProfit);
        assert.equal(
          bs.summary.totalAssets,
          (
            Number(bs.summary.totalLiabilities) + Number(bs.summary.totalEquity)
          ).toFixed(2),
        );
        assert.equal(
          (
            waiting.summary.due +
            waiting.summary.daybook -
            waiting.summary.credit
          ).toFixed(2),
          bs.summary.receivable,
        );
        return {
          cost: Number(pnl.cogs),
          owed: Number(bs.summary.receivable),
          sales: Number(pnl.revenue),
        };
      };
      const change = (
        from: Awaited<ReturnType<typeof figures>>,
        to: Awaited<ReturnType<typeof figures>>,
      ) => [
        Math.round((to.sales - from.sales) * 100) / 100,
        Math.round((to.cost - from.cost) * 100) / 100,
        Math.round((to.owed - from.owed) * 100) / 100,
      ];
      const sendBack = async (
        found: {
          id: number;
          items: Array<{
            id: number;
            productId: number;
            productName: string;
            unitPrice: string;
          }>;
        },
        quantity: number,
      ) => {
        const line = found.items[0]!;
        const { return: created } = await invokeProcedure<{
          return: { id: number };
        }>(returnsRouter.submit, adminContext, {
          orderId: found.id,
          refundType: "cash",
          additionalCharge: "0",
          returnedItems: [
            {
              orderItemId: line.id,
              productId: line.productId,
              productName: line.productName,
              reason: "damaged",
              returnQty: quantity,
              unitPrice: line.unitPrice,
            },
          ],
        });
        return created.id;
      };
      const approve = (returnId: number, restockItems: boolean) =>
        invokeProcedure(returnsRouter.processReturn, adminContext, {
          action: "approve",
          refundType: "cash",
          restockItems,
          returnId,
        });

      const before = await figures();
      // Not paid yet, and the empty the customer gave is handed back.
      const unpaidReturn = await sendBack(exchangeOrder!, 1);
      await approve(unpaidReturn, true);
      const afterUnpaid = await figures();
      assert.deepEqual(change(before, afterUnpaid), [-80, -52, -80]);
      await assert.rejects(approve(unpaidReturn, true));
      assert.deepEqual(await figures(), afterUnpaid);
      const returnedOrder = await db.query.order.findFirst({
        where: eq(order.id, exchangeOrder!.id),
      });
      assert.equal(returnedOrder?.dueAmount, "0.00");
      assert.equal(returnedOrder?.returnAmount, "80.00");
      assert.equal(
        (
          await db.query.inventory.findFirst({
            where: eq(inventory.id, testInventoryId),
          })
        )?.availableQty,
        "1.00",
      );
      const shown = await getOwnerReturnDetail({
        owner: { kind: "shop", id: shopId },
        returnId: unpaidReturn,
      });
      assert.equal(shown.status, "refunded");

      // More than was delivered: nothing changes.
      const tooMany = await sendBack(exchangeOrder!, 1);
      await assert.rejects(approve(tooMany, true), /more returned than/);
      assert.deepEqual(await figures(), afterUnpaid);

      // Paid for, and the goods are not put back: the cost stays, and the
      // money is owed back to the customer.
      const { payCustomerOrder } = await import("../../services/customer-pay");
      const { ensurePosPaymentAccount } = await import(
        "../../services/owner-finance-accounts"
      );
      const paidOrder = await db.query.order.findFirst({
        where: eq(order.id, pickupPlacement.order.id),
        with: { items: true },
      });
      const paidBill = await db.query.invoice.findFirst({
        where: eq(invoice.orderId, pickupPlacement.order.id),
      });
      assert.ok(paidBill && Number(paidBill.dueAmount) > 0);
      assert.ok(paidOrder);
      const price = Number(paidOrder.items[0]!.unitPrice);
      // The consumer pays in the app; the shop receives that same payment.
      const { buyerSentPayment } = await import("./buyer-payment-reference");
      await db.insert(schema.payment).values({
        amount: paidOrder.dueAmount,
        orderId: paidOrder.id,
        paymentMethod: "bank_transfer",
        paymentProvider: "manual_bank",
        referenceNo: "TX-1",
        status: "pending",
      });
      assert.ok(await buyerSentPayment(paidOrder.id));
      await db.transaction(async (tx) => {
        const shop = { ownerId: shopId, ownerType: "shop" as const };
        const account = await ensurePosPaymentAccount(tx, {
          ...shop,
          method: "cash",
        });
        await payCustomerOrder(tx, { ...shop, actorId: shopId }, {
          amount: Number(paidOrder.dueAmount),
          idempotencyKey: `return-${suffix}`,
          invoiceIds: [paidBill.id],
          orderId: paidOrder.id,
          paymentAccountId: account.id,
          paymentMethod: "cash",
        });
      });
      assert.equal(await buyerSentPayment(paidOrder.id), null);
      const receipts = await db.query.payment.findMany({
        where: eq(schema.payment.orderId, paidOrder.id),
      });
      assert.deepEqual(
        receipts.map((row) => [row.status, row.referenceNo, row.amount]),
        [["completed", "TX-1", paidOrder.dueAmount]],
      );
      const afterPay = await figures();
      await approve(await sendBack(paidOrder, 1), false);
      const afterPaid = await figures();
      assert.deepEqual(change(afterPay, afterPaid), [-price, 0, -price]);

    } finally {
      if (inventoryId) {
        await db
          .update(inventory)
                    .set({ availableQty: "4.00", reservedQty: "0.00" })
          .where(eq(inventory.id, inventoryId));
      }
      await db.delete(deliveryGroup).where(eq(deliveryGroup.shopId, shopId));
      await db
        .delete(emptyPackMovement)
        .where(eq(emptyPackMovement.ownerId, shopId));
      await db.delete(emptyPackStock).where(eq(emptyPackStock.ownerId, shopId));
      await db
        .delete(schema.financialLedger)
        .where(eq(schema.financialLedger.ownerId, shopId));
      await db
        .delete(schema.purchase)
        .where(eq(schema.purchase.warehouseId, shopId));
      await db
        .delete(schema.supplier)
        .where(eq(schema.supplier.addedBy, shopId));
      // Handing an order over books its sale and records its payment.
      await db
        .delete(schema.journalEntry)
        .where(eq(schema.journalEntry.ownerId, shopId));
      await db
        .delete(schema.payment)
        .where(
          inArray(
            schema.payment.orderId,
            db
              .select({ id: order.id })
              .from(order)
              .where(eq(order.shopId, shopId)),
          ),
        );
      await db.delete(invoice).where(eq(invoice.customerId, consumerId));
            await db.delete(invoice).where(eq(invoice.customerId, secondConsumerId));
      await db.delete(invoice).where(eq(invoice.customerId, pickupConsumerId));
      await db.delete(user).where(eq(user.id, riderId));
            await db.delete(user).where(eq(user.id, otherRiderId));
      await db.delete(user).where(eq(user.id, consumerId));
            await db.delete(user).where(eq(user.id, secondConsumerId));
      await db.delete(user).where(eq(user.id, pickupConsumerId));
      if (productId) {
        await db.delete(product).where(eq(product.id, productId));
      }
      await db.delete(user).where(eq(user.id, shopId));
            await db.delete(user).where(eq(user.id, otherShopId));

      // Guard against a partial fixture creation before relations existed.
      await db
        .delete(cartItem)
        .where(
          and(
            eq(cartItem.productId, productId ?? -1),
            eq(cartItem.shopId, shopId),
          ),
        );
      await db.delete(cart).where(eq(cart.userId, consumerId));
            await db.delete(cart).where(eq(cart.userId, secondConsumerId));
      await db.delete(cart).where(eq(cart.userId, pickupConsumerId));
    }
  },
);
