import { z } from "zod";

import { shopPermissionProcedure } from "../index";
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
import { shopTenantId } from "../shop-portal-scope";

function shopOwner(user: {
  id: string;
  role?: string | null;
  name: string;
  shopName?: string | null;
}): OfferOwner {
  return {
    kind: "shop",
    id: shopTenantId(user),
    name: user.shopName || user.name,
  };
}

/** The retailer's My Offers page (see services/owner-offers.ts). */
export const retailerOfferRouter = {
  getCreationOptions: shopPermissionProcedure("shop_promotions", "view")
    .route({
      method: "GET",
      path: "/retailer-offers/creation-options",
      tags: ["Retailer Offers"],
      summary: "Get eligible templates and store offer options",
    })
    .input(z.object({}).optional())
    .handler(({ context }) =>
      getOfferCreationOptions(shopOwner(context.session.user)),
    ),

  getDashboard: shopPermissionProcedure("shop_promotions", "view")
    .route({
      method: "GET",
      path: "/retailer-offers",
      tags: ["Retailer Offers"],
      summary: "Get My Offers, KPIs, and alerts",
    })
    .input(dashboardInputSchema)
    .handler(({ context, input }) =>
      getOfferDashboard(shopOwner(context.session.user), input),
    ),

  getDetail: shopPermissionProcedure("shop_promotions", "view")
    .route({
      method: "GET",
      path: "/retailer-offers/{id}",
      tags: ["Retailer Offers"],
      summary: "Get retailer offer details and performance",
    })
    .input(offerIdInputSchema)
    .handler(({ context, input }) =>
      getOfferDetail(shopOwner(context.session.user), input.id),
    ),

  create: shopPermissionProcedure("shop_promotions", "create")
    .route({
      method: "POST",
      path: "/retailer-offers",
      tags: ["Retailer Offers"],
      summary: "Create an offer from an Admin template",
    })
    .input(createOfferInputSchema)
    .handler(({ context, input }) =>
      createOffer(shopOwner(context.session.user), input),
    ),

  update: shopPermissionProcedure("shop_promotions", "update")
    .route({
      method: "PUT",
      path: "/retailer-offers/{id}",
      tags: ["Retailer Offers"],
      summary: "Edit owner-controlled offer fields",
    })
    .input(updateOfferInputSchema)
    .handler(({ context, input }) =>
      updateOffer(shopOwner(context.session.user), input),
    ),

  setAction: shopPermissionProcedure("shop_promotions", "update")
    .route({
      method: "PATCH",
      path: "/retailer-offers/{id}/action",
      tags: ["Retailer Offers"],
      summary: "Activate, pause, or deactivate an offer",
    })
    .input(offerActionInputSchema)
    .handler(({ context, input }) =>
      setOfferAction(shopOwner(context.session.user), input),
    ),
};
