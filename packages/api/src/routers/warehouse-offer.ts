import { z } from "zod";

import { warehouseProcedure } from "../index";
import {
  createOffer,
  createOfferInputSchema,
  dashboardInputSchema,
  getOfferCreationOptions,
  getOfferDashboard,
  getOfferDetail,
  type OfferOwner,
  offerActionInputSchema,
  offerIdInputSchema,
  setOfferAction,
  updateOffer,
  updateOfferInputSchema,
} from "../services/owner-offers";

function warehouseOwner(user: {
  id: string;
  name: string;
  warehouseName?: string | null;
}): OfferOwner {
  return {
    kind: "warehouse",
    id: user.id,
    name: user.warehouseName || user.name,
  };
}

/**
 * The wholesaler's Promotions page: the same offers the retailer builds from
 * Admin templates (user, 2026-12-16), on templates aimed at wholesalers.
 */
export const warehouseOfferRouter = {
  getCreationOptions: warehouseProcedure
    .route({
      method: "GET",
      path: "/warehouse-offers/creation-options",
      tags: ["Wholesaler Offers"],
      summary: "Get eligible templates and wholesaler offer options",
    })
    .input(z.object({}).optional())
    .handler(({ context }) =>
      getOfferCreationOptions(warehouseOwner(context.session.user)),
    ),

  getDashboard: warehouseProcedure
    .route({
      method: "GET",
      path: "/warehouse-offers",
      tags: ["Wholesaler Offers"],
      summary: "Get the wholesaler's offers, KPIs, and alerts",
    })
    .input(dashboardInputSchema)
    .handler(({ context, input }) =>
      getOfferDashboard(warehouseOwner(context.session.user), input),
    ),

  getDetail: warehouseProcedure
    .route({
      method: "GET",
      path: "/warehouse-offers/{id}",
      tags: ["Wholesaler Offers"],
      summary: "Get wholesaler offer details and performance",
    })
    .input(offerIdInputSchema)
    .handler(({ context, input }) =>
      getOfferDetail(warehouseOwner(context.session.user), input.id),
    ),

  create: warehouseProcedure
    .route({
      method: "POST",
      path: "/warehouse-offers",
      tags: ["Wholesaler Offers"],
      summary: "Create a wholesaler offer from an Admin template",
    })
    .input(createOfferInputSchema)
    .handler(({ context, input }) =>
      createOffer(warehouseOwner(context.session.user), input),
    ),

  update: warehouseProcedure
    .route({
      method: "PUT",
      path: "/warehouse-offers/{id}",
      tags: ["Wholesaler Offers"],
      summary: "Edit owner-controlled wholesaler offer fields",
    })
    .input(updateOfferInputSchema)
    .handler(({ context, input }) =>
      updateOffer(warehouseOwner(context.session.user), input),
    ),

  setAction: warehouseProcedure
    .route({
      method: "PATCH",
      path: "/warehouse-offers/{id}/action",
      tags: ["Wholesaler Offers"],
      summary: "Activate, pause, or deactivate a wholesaler offer",
    })
    .input(offerActionInputSchema)
    .handler(({ context, input }) =>
      setOfferAction(warehouseOwner(context.session.user), input),
    ),
};
