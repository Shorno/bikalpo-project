import { db } from "@bikalpo-project/db";
import { toletBanner } from "@bikalpo-project/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure, publicProcedure } from "../index";
import {
  type BannerPage,
  bannerPages,
  toLetBannerSchema,
} from "../lib/tolet-banner";

/** The table began with To-Let only, whose row is called "landing". */
const rowIds: Record<BannerPage, string> = {
  home: "home",
  "to-let": "landing",
  sellers: "sellers",
};
const pageInput = z.object({ page: z.enum(bannerPages).default("to-let") });

async function readBanner(page: BannerPage) {
  const [row] = await db
    .select()
    .from(toletBanner)
    .where(eq(toletBanner.id, rowIds[page]));
  return { slides: row?.slides ?? [] };
}

export const toLetBannerRouter = {
  getPublic: publicProcedure
    .route({ method: "GET", path: "/to-let/banner", tags: ["To-Let"] })
    .input(pageInput.optional())
    .handler(({ input }) => readBanner(input?.page ?? "to-let")),
  get: adminProcedure
    .input(pageInput)
    .handler(({ input }) => readBanner(input.page)),
  save: adminProcedure
    .input(toLetBannerSchema.extend(pageInput.shape))
    .handler(async ({ input }) => {
      await db
        .insert(toletBanner)
        .values({ id: rowIds[input.page], slides: input.slides })
        .onConflictDoUpdate({
          target: toletBanner.id,
          set: { slides: input.slides, updatedAt: new Date() },
        });
      return { success: true };
    }),
};
