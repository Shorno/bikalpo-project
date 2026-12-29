import {
  area,
  category,
  inventory,
  product,
  productVariant,
  sellerApplication,
  sellerAreaMapping,
  user,
} from "@bikalpo-project/db/schema";
import { type SQL, sql } from "drizzle-orm";

/**
 * Shops whose name or place holds every typed word, so "Mirpur, Dhaka" finds
 * a shop in Mirpur. The place is what the shop card shows, the shop's address
 * and the areas it serves.
 */
export function shopTextMatches(text: string): SQL | undefined {
  const words = text.split(/[\s,]+/).filter(Boolean);
  if (!words.length) return undefined;
  const searchable = sql`concat_ws(' ', ${user.shopName}, ${user.name}, ${user.shopAddress},
    (select concat_ws(' ', ${sellerApplication.area}, ${sellerApplication.district}, ${sellerApplication.division})
      from ${sellerApplication}
      where ${sellerApplication.userId} = ${user.id} and ${sellerApplication.status} = 'approved'
      order by ${sellerApplication.updatedAt} desc, ${sellerApplication.id} desc
      limit 1),
    (select string_agg(${area.name}, ' ')
      from ${sellerAreaMapping}
      join ${area} on ${area.id} = ${sellerAreaMapping.areaId}
      where ${sellerAreaMapping.sellerId} = ${user.id}))`;
  return sql.join(
    words.map(
      (word) =>
        sql`${searchable} ilike ${`%${word.replace(/[%_\\]/g, "\\$&")}%`}`,
    ),
    sql` and `,
  );
}

/** Shops with a product of this category on their store page (isAvailableRetailerStock). */
export function shopSellsCategory(categorySlug: string): SQL {
  return sql`exists (
    select 1
    from ${inventory}
    join ${productVariant} on ${productVariant.id} = ${inventory.variantId}
    join ${product} on ${product.id} = ${productVariant.productId}
    join ${category} on ${category.id} = ${product.categoryId}
    where ${inventory.ownerType} = 'shop'
      and ${inventory.ownerId} = ${user.id}
      and ${inventory.retailPrice} > 0
      and ${productVariant.isActive}
      and ${product.status} = 'active'
      and ${product.visibility} = 'public'
      and ${product.creatorSource} = 'shop'
      and ${product.createdById} = ${user.id}
      and (${product.scheduledAt} is null or ${product.scheduledAt} <= now())
      and ${category.slug} = ${categorySlug})`;
}

/** Kilometres from a point to the shop's map pin; null without a pin. */
export function shopDistanceKm(latitude: number, longitude: number): SQL {
  const isNumber = "^-?[0-9]+([.][0-9]+)?$";
  return sql`case when ${user.shopLat} ~ ${isNumber} and ${user.shopLng} ~ ${isNumber} then
    6371 * 2 * asin(sqrt(least(1,
      power(sin(radians(${user.shopLat}::float8 - ${latitude}::float8) / 2), 2)
      + cos(radians(${latitude}::float8)) * cos(radians(${user.shopLat}::float8))
        * power(sin(radians(${user.shopLng}::float8 - ${longitude}::float8) / 2), 2))))
    end`;
}
