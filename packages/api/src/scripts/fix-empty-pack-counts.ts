/**
 * Corrects the Empty Pack counts from before 2026-12-27. Until then an empty
 * was counted that the customer never brought, a returned Exchange sale kept
 * its empty, and an Exchange purchase never gave one away.
 *
 * It adds the missing moves on the day they happened, with the same keys the
 * app uses now, and works out each count again from all its moves. Running it
 * twice changes nothing.
 *
 * Look only: bun --env-file=apps/server/.env packages/api/src/scripts/fix-empty-pack-counts.ts
 * Save:      add --save
 */
import { db } from "@bikalpo-project/db";
import { sql } from "drizzle-orm";

const save = process.argv.includes("--save");

/** Every move that should have been written, and was not. */
const missing = sql`
  select * from (
    -- Paid for instead of brought.
    select m.owner_type, m.owner_id, m.variant_id, 'exchange_in'::empty_pack_movement_type as movement_type,
      -oi.converted_to_new_qty as quantity, m.order_id, m.order_item_id,
      'exchange-not-brought:' || oi.id as source_key,
      'Correction: the customer brought no empty cylinder' as notes, m.created_at
    from empty_pack_movement m
    join order_item oi on oi.id = m.order_item_id
    where m.source_key = 'exchange:' || m.owner_type || ':' || m.owner_id || ':' || oi.id
      and oi.converted_to_new_qty > 0
      and m.quantity = coalesce(oi.modified_qty, oi.quantity) - coalesce(oi.returned_qty, 0)
    union all
    -- Given to the wholesaler when the order was received.
    select b.owner_type, o.user_id, oi.target_variant_id, 'supplier_return', oi.received_qty, o.id, oi.id,
      'exchange-given:' || b.owner_type || ':' || o.user_id || ':' || oi.id || ':' || oi.received_qty,
      'Empty cylinder given for an Exchange purchase', o.received_at
    from order_item oi
    join "order" o on o.id = oi.order_id
    join "user" u on u.id = o.user_id
    cross join lateral (
      select (case when u.role = 'warehouse' then 'warehouse' else 'shop' end)::inventory_owner_type as owner_type
    ) b
    where o.order_type = 'b2b' and oi.cylinder_sale_mode = 'exchange' and o.received_at is not null
      and oi.received_qty > 0 and oi.target_variant_id is not null
      and not exists (
        select 1 from empty_pack_movement m
        where m.order_item_id = oi.id and starts_with(m.source_key, 'exchange-given:')
      )
    union all
    -- Given with a supplier's bill ("Empty return").
    select p.owner_type, p.warehouse_id, pi.variant_id, 'supplier_return', round(pi.exchange_qty)::int, null, null,
      'purchase-given:' || pi.id, 'Empty cylinder given for an Exchange purchase', p.received_at
    from purchase_item pi
    join purchase p on p.id = pi.purchase_id
    where p.status = 'received' and p.received_at is not null and pi.variant_id is not null
      and round(pi.exchange_qty) > 0
    union all
    -- Both sides of a return, on the day the goods were collected.
    select side.owner_type::inventory_owner_type, side.owner_id, side.variant_id,
      side.movement_type::empty_pack_movement_type, -(item->>'quantity')::int, o.id, oi.id,
      'exchange-return:' || r.id || ':' || oi.id || ':' || side.name, side.notes, r.collected_at
    from order_return r
    cross join lateral jsonb_array_elements(r.items) item
    join order_item oi on oi.id = (item->>'orderItemId')::int
    join "order" o on o.id = oi.order_id
    cross join lateral (values
      ('seller', 'warehouse', o.warehouse_id, oi.variant_id, 'exchange_in', 'Empty cylinder given back: Exchange sale returned'),
      ('buyer', 'shop', o.user_id, coalesce(oi.target_variant_id, oi.variant_id), 'supplier_return', 'Empty cylinder received back: Exchange purchase returned')
    ) side(name, owner_type, owner_id, variant_id, movement_type, notes)
    where o.order_type = 'b2b' and oi.cylinder_sale_mode = 'exchange' and r.collected_at is not null
      and (item->>'quantity')::int > 0 and side.variant_id is not null
  ) as found
  where not exists (select 1 from empty_pack_movement m where m.source_key = found.source_key)`;

type Move = {
  available: number;
  movement_type: string;
  name: string;
  owner_id: string;
  owner_type: string;
  product: string;
  quantity: number;
  variant_id: number;
};

await db.transaction(async (tx) => {
  if (save) {
    await tx.execute(
      sql`lock table empty_pack_stock, empty_pack_movement in share row exclusive mode`,
    );
  }
  const { rows } = await tx.execute(sql`
    with missing as (${missing}), moves as (
      select owner_type, owner_id, variant_id, movement_type, quantity, created_at, id from empty_pack_movement
      union all
      select owner_type, owner_id, variant_id, movement_type, quantity, created_at, null from missing
    )
    select m.owner_type, m.owner_id, m.variant_id, m.movement_type, m.quantity,
      coalesce(s.available_qty, 0) as available, coalesce(u.shop_name, u.name) as name,
      p.name || ' ' || coalesce(v.unit_label, '') as product
    from moves m
    join "user" u on u.id = m.owner_id
    join product_variant v on v.id = m.variant_id
    join product p on p.id = v.product_id
    left join empty_pack_stock s on s.owner_type = m.owner_type and s.owner_id = m.owner_id and s.variant_id = m.variant_id
    order by m.created_at, m.id nulls last`);
  const counts = new Map<string, Move & { given: number; now: number }>();
  for (const move of rows as unknown as Move[]) {
    const key = `${move.owner_type}:${move.owner_id}:${move.variant_id}`;
    const count = counts.get(key) ?? { ...move, given: 0, now: 0 };
    const change =
      move.movement_type === "exchange_in" ? move.quantity : -move.quantity;
    count.now = Math.max(0, count.now + change);
    if (move.movement_type === "supplier_return") {
      count.given = Math.max(0, count.given + move.quantity);
    }
    counts.set(key, count);
  }
  console.table(
    [...counts.values()].map((count) => ({
      owner: count.name,
      product: count.product,
      before: count.available,
      after: count.now,
      change: count.now === count.available ? "" : count.now - count.available,
    })),
  );
  if (!save) return;
  await tx.execute(sql`
    insert into empty_pack_movement (owner_type, owner_id, variant_id, movement_type, quantity, order_id, order_item_id, source_key, notes, created_at)
    ${missing}`);
  for (const count of counts.values()) {
    await tx.execute(sql`
      insert into empty_pack_stock (owner_type, owner_id, variant_id, available_qty, returned_qty)
      values (${count.owner_type}, ${count.owner_id}, ${count.variant_id}, ${count.now}, ${count.given})
      on conflict (owner_type, owner_id, variant_id)
      do update set available_qty = ${count.now}, returned_qty = ${count.given}, updated_at = now()`);
  }
});
console.log(
  save ? "Saved." : "Nothing was saved. Add --save to correct these counts.",
);
process.exit(0);
