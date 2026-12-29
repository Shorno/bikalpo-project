import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { type SQL, sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  shopDistanceKm,
  shopSellsCategory,
  shopTextMatches,
} from "./shop-search";

test("shops are found by name, place and what they sell, nearest first", async () => {
  const pg = new PGlite();
  const dialect = new PgDialect();
  const ids = async (query: SQL) => {
    const { sql: text, params } = dialect.sqlToQuery(query);
    const { rows } = await pg.query<{ id: string }>(text, params);
    return rows.map((row) => row.id).join(",");
  };
  const byText = (text: string) =>
    ids(
      sql`select id from "user" where ${shopTextMatches(text) ?? sql`true`} order by id`,
    );
  const byCategory = (slug: string) =>
    ids(
      sql`select id from "user" where ${shopSellsCategory(slug)} order by id`,
    );
  try {
    await pg.exec(`
      create table "user" (id text, name text, shop_name text, shop_address text, shop_lat text, shop_lng text);
      create table seller_application (id text, user_id text, area text, district text, division text, status text, updated_at timestamp);
      create table area (id int, name text);
      create table seller_area_mapping (seller_id text, area_id int);
      create table category (id int, slug text);
      create table product (id int, category_id int, status text, visibility text, creator_source text, created_by_id text, scheduled_at timestamp);
      create table product_variant (id int, product_id int, is_active boolean);
      create table inventory (owner_type text, owner_id text, variant_id int, retail_price numeric);

      insert into "user" values
        ('a', 'Rahim', 'Gas House', 'Road 2, Section 10', '23.8069', '90.3687'),
        ('b', 'Karim', '100% Store', 'Uttara, Dhaka', '23.8759', '90.3795'),
        ('c', 'Salma', 'Corner Shop', null, null, 'not a number');
      insert into seller_application values
        ('1', 'a', 'Banani', 'Dhaka', 'Dhaka', 'approved', '2025-01-01'),
        ('2', 'a', 'Mirpur', 'Dhaka', 'Dhaka', 'approved', '2026-01-01'),
        ('3', 'a', 'Gulshan', 'Dhaka', 'Dhaka', 'pending', '2026-02-01');
      insert into area values (1, 'Sylhet Sadar');
      insert into seller_area_mapping values ('c', 1);
      insert into category values (1, 'lpg'), (2, 'rice');
      insert into product values
        (1, 1, 'active', 'public', 'shop', 'a', null),
        (2, 1, 'inactive', 'public', 'shop', 'b', null),
        (3, 2, 'active', 'public', 'shop', 'b', null),
        (4, 1, 'active', 'public', 'shop', 'c', '2999-01-01'),
        (5, 1, 'active', 'public', 'warehouse', 'w', null);
      insert into product_variant values (1, 1, true), (2, 2, true), (3, 3, true), (4, 4, true), (5, 5, true);
      insert into inventory values
        ('shop', 'a', 1, 2200), ('shop', 'b', 2, 2200), ('shop', 'b', 3, 80),
        ('shop', 'c', 4, 2200), ('shop', 'c', 5, 2200);
    `);

    assert.equal(await byText("mirpur"), "a");
    assert.equal(await byText("Mirpur, Dhaka"), "a");
    assert.equal(await byText("dhaka"), "a,b");
    assert.equal(await byText("corner"), "c");
    assert.equal(await byText("sylhet"), "c");
    // Only the latest approved registration counts, as on the card.
    assert.equal(await byText("banani"), "");
    assert.equal(await byText("gulshan"), "");
    // A percent sign is a character, not "anything".
    assert.equal(await byText("%"), "b");
    assert.equal(await byText(" , "), "a,b,c");

    assert.equal(await byCategory("lpg"), "a");
    assert.equal(await byCategory("rice"), "b");
    assert.equal(await byCategory("oil"), "");
    await pg.exec("update inventory set retail_price = null where owner_id = 'a'");
    assert.equal(await byCategory("lpg"), "");

    // Uttara is nearest to the airport; a shop without a pin comes last.
    assert.equal(
      await ids(
        sql`select id from "user" order by ${shopDistanceKm(23.85, 90.4)} asc nulls last, id`,
      ),
      "b,a,c",
    );
    const { sql: text, params } = dialect.sqlToQuery(
      sql`select ${shopDistanceKm(23.8759, 90.3795)} as km from "user" where id = 'a'`,
    );
    const { rows } = await pg.query<{ km: number }>(text, params);
    assert.ok(Math.abs(rows[0].km - 7.75) < 0.1, `${rows[0].km} km`);
  } finally {
    await pg.close();
  }
});
