/**
 * Barikoi Location API Router
 *
 * Proxies Barikoi API calls through the server to keep the API key secure.
 * Provides autocomplete and reverse geocoding endpoints for the onboarding wizard.
 */
import { z } from "zod";
import { publicProcedure } from "../index";
import {
  normalizeBarikoiAutocompletePlace,
  normalizeBarikoiReversePlace,
} from "./barikoi-location";
import { askBarikoi } from "../services/barikoi-client";

export const barikoiRouter = {
  // ── Autocomplete: search for places ─────────────────────────
  autocomplete: publicProcedure
    .route({
      method: "GET",
      path: "/barikoi/autocomplete",
      tags: ["Barikoi"],
      summary: "Autocomplete place search via Barikoi API",
    })
    .input(
      z.object({
        q: z.string().min(2),
        city: z.string().optional(),
      }),
    )
    .handler(async ({ input }) => {
      const data = await askBarikoi("autocomplete/place", {
        q: input.q,
        sub_area: "true",
        sub_district: "true",
        ...(input.city ? { city: input.city } : {}),
      });

      if (Array.isArray(data?.places)) {
        return data.places.flatMap((place: Record<string, unknown>) => {
          const normalized = normalizeBarikoiAutocompletePlace(place);
          return normalized ? [normalized] : [];
        });
      }

      return [];
    }),

  // ── Reverse Geocode: lat/lng → address ──────────────────────
  reverseGeocode: publicProcedure
    .route({
      method: "GET",
      path: "/barikoi/reverse-geocode",
      tags: ["Barikoi"],
      summary: "Reverse geocode coordinates via Barikoi API",
    })
    .input(
      z.object({
        latitude: z.number(),
        longitude: z.number(),
      }),
    )
    .handler(async ({ input }) => {
      const data = await askBarikoi("reverse/geocode", {
        longitude: input.longitude.toString(),
        latitude: input.latitude.toString(),
        district: "true",
        address: "true",
        area: "true",
        division: "true",
        sub_district: "true",
        thana: "true",
        post_code: "true",
      });

      return data?.place
        ? normalizeBarikoiReversePlace(data.place as Record<string, unknown>)
        : null;
    }),
};
