import { db } from "@bikalpo-project/db";
import { buyerNotification } from "@bikalpo-project/db/schema";
import { and, count, desc, eq, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import { consumerProcedure } from "../index";

const LIST_LENGTH = 30;

/** The bell in the consumer's header. */
export const buyerNotificationRouter = {
  list: consumerProcedure
    .route({
      method: "GET",
      path: "/customer/notifications",
      tags: ["Customer"],
      summary: "Get my latest notifications and how many are unread",
    })
    .handler(async ({ context }) => {
      const userId = context.session.user.id;
      const [rows, [unread]] = await Promise.all([
        db.query.buyerNotification.findMany({
          where: eq(buyerNotification.userId, userId),
          orderBy: desc(buyerNotification.id),
          limit: LIST_LENGTH,
          with: {
            order: {
              columns: { orderNumber: true, isOpenOrder: true, shopId: true },
            },
            shop: { columns: { name: true, shopName: true } },
          },
        }),
        db
          .select({ total: count() })
          .from(buyerNotification)
          .where(
            and(
              eq(buyerNotification.userId, userId),
              isNull(buyerNotification.readAt),
            ),
          ),
      ]);
      return {
        unread: unread?.total ?? 0,
        items: rows.map((row) => ({
          id: row.id,
          type: row.type,
          orderId: row.orderId,
          orderNumber: row.order.orderNumber,
          /** An open order that no shop has yet has its own page. */
          isOpenRequest: row.order.isOpenOrder && !row.order.shopId,
          shopName: row.shop ? row.shop.shopName || row.shop.name : null,
          at: row.createdAt,
          isRead: row.readAt !== null,
        })),
      };
    }),

  /** Up to the newest one the buyer saw, so one that just came stays unread. */
  markRead: consumerProcedure
    .route({
      method: "POST",
      path: "/customer/notifications/read",
      tags: ["Customer"],
      summary: "Mark my notifications as read",
    })
    .input(z.object({ upToId: z.number().int().positive() }))
    .handler(async ({ context, input }) => {
      await db
        .update(buyerNotification)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(buyerNotification.userId, context.session.user.id),
            lte(buyerNotification.id, input.upToId),
            isNull(buyerNotification.readAt),
          ),
        );
      return { success: true };
    }),
};
