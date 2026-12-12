import { db } from "@bikalpo-project/db";
import {
  inventory,
  product,
  productVariant,
  user,
  warehouseApplication,
  warehouseFollower,
} from "@bikalpo-project/db/schema";
import {
  canShopActorAccessModule,
  resolveShopPortalActor,
} from "@bikalpo-project/auth/shop-staff-access";
import { ORPCError } from "@orpc/server";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  publicProcedure,
  shopOrWarehousePermissionProcedure,
  warehouseProcedure,
} from "../index";
import { shopOrWarehouseOwnerScope, shopSessionUser } from "../shop-portal-scope";

/**
 * Follow rules (client review 2026-12-12):
 * - a retailer may follow wholesalers;
 * - a wholesaler may follow other wholesalers;
 * - consumers can't follow wholesalers (they keep following retailers
 *   through `shop_follower`).
 */
/** How many photos a Following card slides through (client design: 4–5). */
const SLIDER_PHOTOS = 5;

type Follower = { followerType: "shop" | "warehouse"; followerId: string };

/** Who the signed-in user would follow as, or null if they can't follow. */
function followerFor(sessionUser?: {
  id: string;
  role?: string | null;
}): Follower | null {
  if (!sessionUser) return null;
  if (sessionUser.role === "warehouse") {
    return { followerType: "warehouse", followerId: sessionUser.id };
  }
  const portal = resolveShopPortalActor(shopSessionUser(sessionUser));
  if (portal && canShopActorAccessModule(portal.actor, "network")) {
    return { followerType: "shop", followerId: portal.shopId };
  }
  return null;
}

function followerFromScope(sessionUser: {
  id: string;
  role?: string | null;
}): Follower {
  const scope = shopOrWarehouseOwnerScope(sessionUser, "network");
  return { followerType: scope.ownerType, followerId: scope.ownerId };
}

async function followerCount(warehouseId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(warehouseFollower)
    .where(eq(warehouseFollower.warehouseId, warehouseId));
  return Number(row?.value ?? 0);
}

async function findWarehouse(warehouseId: string) {
  const warehouse = await db.query.user.findFirst({
    where: and(eq(user.id, warehouseId), eq(user.role, "warehouse")),
    columns: { id: true },
  });
  if (!warehouse) {
    throw new ORPCError("NOT_FOUND", { message: "Wholesaler not found" });
  }
  return warehouse;
}

const warehouseInput = z.object({ warehouseId: z.string().trim().min(1) });

async function setFollow(
  follower: Follower,
  warehouseId: string,
  follow: boolean,
) {
  const warehouse = await findWarehouse(warehouseId);
  if (warehouse.id === follower.followerId) {
    throw new ORPCError("BAD_REQUEST", {
      message: "You can't follow your own store",
    });
  }
  if (follow) {
    await db
      .insert(warehouseFollower)
      .values({ ...follower, warehouseId: warehouse.id })
      .onConflictDoNothing();
  } else {
    await db
      .delete(warehouseFollower)
      .where(
        and(
          eq(warehouseFollower.followerId, follower.followerId),
          eq(warehouseFollower.warehouseId, warehouse.id),
        ),
      );
  }
  return {
    following: follow,
    followerCount: await followerCount(warehouse.id),
  };
}

export const warehouseFollowRouter = {
  /** For the store page: the count, and whether the viewer follows it. */
  status: publicProcedure
    .route({
      method: "GET",
      path: "/warehouse-follow/{warehouseId}/status",
      tags: ["Warehouse Follow"],
      summary: "Follower count and the viewer's follow state for a wholesaler",
    })
    .input(warehouseInput)
    .handler(async ({ context, input }) => {
      const follower = followerFor(context.session?.user);
      const isOwnStore = follower?.followerId === input.warehouseId;
      const [total, existing] = await Promise.all([
        followerCount(input.warehouseId),
        follower && !isOwnStore
          ? db.query.warehouseFollower.findFirst({
              where: and(
                eq(warehouseFollower.followerId, follower.followerId),
                eq(warehouseFollower.warehouseId, input.warehouseId),
              ),
              columns: { followerId: true },
            })
          : undefined,
      ]);
      return {
        followerCount: total,
        canFollow: Boolean(follower) && !isOwnStore,
        isOwnStore,
        following: Boolean(existing),
      };
    }),

  follow: shopOrWarehousePermissionProcedure(
    "shop_connections",
    "create",
    "network",
  )
    .route({
      method: "POST",
      path: "/warehouse-follow/{warehouseId}",
      tags: ["Warehouse Follow"],
      summary: "Follow a wholesaler",
    })
    .input(warehouseInput)
    .handler(({ context, input }) =>
      setFollow(followerFromScope(context.session.user), input.warehouseId, true),
    ),

  unfollow: shopOrWarehousePermissionProcedure(
    "shop_connections",
    "delete",
    "network",
  )
    .route({
      method: "DELETE",
      path: "/warehouse-follow/{warehouseId}",
      tags: ["Warehouse Follow"],
      summary: "Unfollow a wholesaler",
    })
    .input(warehouseInput)
    .handler(({ context, input }) =>
      setFollow(
        followerFromScope(context.session.user),
        input.warehouseId,
        false,
      ),
    ),

  /**
   * The Following page: one card per followed wholesaler, laid out as in the
   * client's design (images, name, area + district, business category),
   * with search, a Type (business category) filter and a sort.
   */
  following: shopOrWarehousePermissionProcedure(
    "shop_connections",
    "view",
    "network",
  )
    .route({
      method: "GET",
      path: "/warehouse-follow/following",
      tags: ["Warehouse Follow"],
      summary: "Wholesalers the signed-in retailer or wholesaler follows",
    })
    .input(
      z
        .object({
          search: z.string().trim().max(100).optional(),
          category: z.string().trim().max(100).optional(),
          sort: z.enum(["recent", "oldest", "name"]).default("recent"),
        })
        .default({ sort: "recent" }),
    )
    .handler(async ({ context, input }) => {
      const { followerId } = followerFromScope(context.session.user);
      const rows = await db
        .select({
          id: user.id,
          name: user.name,
          warehouseName: user.warehouseName,
          slug: user.warehouseSlug,
          address: user.warehouseAddress,
          image: user.image,
          area: warehouseApplication.area,
          district: warehouseApplication.district,
          category: warehouseApplication.businessCategory,
          profilePhoto: warehouseApplication.profilePhotoUrl,
          followedAt: warehouseFollower.createdAt,
        })
        .from(warehouseFollower)
        .innerJoin(user, eq(user.id, warehouseFollower.warehouseId))
        .leftJoin(
          warehouseApplication,
          and(
            eq(warehouseApplication.userId, user.id),
            eq(warehouseApplication.status, "approved"),
          ),
        )
        .where(eq(warehouseFollower.followerId, followerId))
        .orderBy(desc(warehouseFollower.createdAt));

      // One card per wholesaler even if it has more than one approved
      // application.
      const seen = new Set<string>();
      const stores = rows.filter((row) => {
        if (seen.has(row.id)) return false;
        seen.add(row.id);
        return true;
      });

      const ids = stores.map((row) => row.id);
      const [followers, photos] = ids.length
        ? await Promise.all([
            db
              .select({ id: warehouseFollower.warehouseId, value: count() })
              .from(warehouseFollower)
              .where(inArray(warehouseFollower.warehouseId, ids))
              .groupBy(warehouseFollower.warehouseId),
            // The slider shows photos of products the wholesaler stocks
            // (user's choice 2026-12-12; there is no store photo gallery).
            db
              .selectDistinct({ id: inventory.ownerId, url: product.image })
              .from(inventory)
              .innerJoin(
                productVariant,
                eq(productVariant.id, inventory.variantId),
              )
              .innerJoin(product, eq(product.id, productVariant.productId))
              .where(
                and(
                  eq(inventory.ownerType, "warehouse"),
                  inArray(inventory.ownerId, ids),
                ),
              ),
          ])
        : [[], []];
      const followersById = new Map(
        followers.map((row) => [row.id, Number(row.value)]),
      );
      const photosById = new Map<string, string[]>();
      for (const photo of photos) {
        if (!photo.url?.trim()) continue;
        const list = photosById.get(photo.id) ?? [];
        if (list.length < SLIDER_PHOTOS) list.push(photo.url);
        photosById.set(photo.id, list);
      }

      const all = stores.map((row) => {
        const own = row.image || row.profilePhoto;
        const products = photosById.get(row.id) ?? [];
        return {
          id: row.id,
          name: row.warehouseName || row.name,
          slug: row.slug,
          location:
            [row.area, row.district].filter(Boolean).join(", ") ||
            row.address ||
            null,
          category: row.category?.trim() || null,
          images: (own ? [own, ...products] : products).slice(0, SLIDER_PHOTOS),
          followedAt: row.followedAt,
          followerCount: followersById.get(row.id) ?? 0,
        };
      });

      const categories = [
        ...new Set(all.map((item) => item.category).filter(Boolean)),
      ].sort() as string[];
      const needle = input.search?.toLowerCase();
      const items = all
        .filter(
          (item) =>
            (!input.category || item.category === input.category) &&
            (!needle ||
              item.name.toLowerCase().includes(needle) ||
              item.location?.toLowerCase().includes(needle) ||
              item.category?.toLowerCase().includes(needle)),
        )
        .sort((a, b) =>
          input.sort === "name"
            ? a.name.localeCompare(b.name)
            : input.sort === "oldest"
              ? a.followedAt.getTime() - b.followedAt.getTime()
              : b.followedAt.getTime() - a.followedAt.getTime(),
        );

      return { items, categories, total: all.length };
    }),

  /** For the wholesaler's own My Store page. */
  myFollowerCount: warehouseProcedure
    .route({
      method: "GET",
      path: "/warehouse-follow/mine",
      tags: ["Warehouse Follow"],
      summary: "How many retailers and wholesalers follow my store",
    })
    .handler(async ({ context }) => {
      const rows = await db
        .select({ type: warehouseFollower.followerType, value: count() })
        .from(warehouseFollower)
        .where(eq(warehouseFollower.warehouseId, context.session.user.id))
        .groupBy(warehouseFollower.followerType);
      const byType = Object.fromEntries(
        rows.map((row) => [row.type, Number(row.value)]),
      );
      return {
        total: (byType.shop ?? 0) + (byType.warehouse ?? 0),
        retailers: byType.shop ?? 0,
        wholesalers: byType.warehouse ?? 0,
      };
    }),
};
