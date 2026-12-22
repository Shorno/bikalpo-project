import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { shopOrWarehousePermissionProcedure } from "../index";
import {
  closeDay,
  DayCloseError,
  loadDaybook,
  loadDayClose,
  loadNotifications,
} from "../services/daybook";
import { shopOrWarehouseOwnerScope } from "../shop-portal-scope";

const viewDaybook = shopOrWarehousePermissionProcedure(
  "shop_daybook",
  "view",
  "finance",
);

/** The Daybook of a shop or a wholesaler (client Daybook.pdf, 2026-12-22). */
export const daybookRouter = {
  getToday: viewDaybook.handler(({ context }) =>
    loadDaybook(shopOrWarehouseOwnerScope(context.session.user, "finance")),
  ),

  getNotifications: viewDaybook.handler(({ context }) =>
    loadNotifications(
      shopOrWarehouseOwnerScope(context.session.user, "finance"),
    ),
  ),

  getDayClose: viewDaybook.handler(({ context }) =>
    loadDayClose(shopOrWarehouseOwnerScope(context.session.user, "finance")),
  ),

  // Closing posts the cash difference, so it needs the right to record money.
  closeDay: shopOrWarehousePermissionProcedure(
    "shop_transactions",
    "create",
    "finance",
  )
    .input(
      z.object({
        countedCash: z.number().min(0).max(1_000_000_000),
        /** The system cash on screen, so a stale page can't close the day. */
        expectedSystemCash: z.number(),
      }),
    )
    .handler(async ({ context, input }) => {
      try {
        return await closeDay(
          shopOrWarehouseOwnerScope(context.session.user, "finance"),
          { ...input, actorId: context.session.user.id },
        );
      } catch (error) {
        if (error instanceof DayCloseError) {
          throw new ORPCError("BAD_REQUEST", { message: error.message });
        }
        throw error;
      }
    }),
};
