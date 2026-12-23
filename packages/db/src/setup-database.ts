/**
 * Builds a new, EMPTY database (a new PC or a new server).
 *
 *   pnpm --filter @bikalpo-project/db db:setup
 *
 * The migration files cannot be replayed from the first one: tables were added
 * to the old server outside them. So this creates the schema as of the baseline
 * (src/baseline), then records the migrations it covers as applied. From then
 * on use `pnpm db:migrate` as usual.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { Client } from "pg";

/** The last migration that src/baseline already contains. */
const BASELINE_TAG = "0124_allow_many_open_requests";

/** Used by column defaults, so they must exist before the tables. */
const SEQUENCES = [
  "stock_receipt_number_seq",
  "catalog_variant_global_sku_seq",
  "retailer_pos_invoice_seq",
  "warehouse_damage_entry_no_seq",
  "warehouse_pos_invoice_seq",
];

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, "../../../apps/server/.env") });

const read = (file: string) => readFileSync(path.join(here, file), "utf8");

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{ count: number }>(
      "select count(*)::int as count from pg_tables where schemaname = 'public'",
    );
    if (rows[0]?.count) {
      throw new Error(
        `This database already has ${rows[0].count} tables. db:setup only fills an empty one; use db:migrate instead.`,
      );
    }

    const journal = JSON.parse(read("migrations/meta/_journal.json")) as {
      entries: { tag: string; when: number }[];
    };
    const last = journal.entries.findIndex((entry) => entry.tag === BASELINE_TAG);
    if (last === -1) throw new Error(`${BASELINE_TAG} is not in the journal`);
    const covered = journal.entries.slice(0, last + 1);

    await client.query("begin");
    // The app saves and reads every time as UTC. PostgreSQL takes the time zone
    // of the PC it is installed on, which would put new rows hours ahead.
    await client.query(
      `do $$ begin execute format('alter database %I set timezone to %L', current_database(), 'UTC'); end $$`,
    );
    for (const name of SEQUENCES) {
      await client.query(`create sequence "public"."${name}"`);
    }
    await client.query(read("baseline/schema.sql"));
    await client.query(read("baseline/extras.sql"));

    await client.query(`create schema if not exists drizzle`);
    await client.query(
      `create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`,
    );
    for (const entry of covered) {
      const hash = createHash("sha256")
        .update(readFileSync(path.join(here, "migrations", `${entry.tag}.sql`)))
        .digest("hex");
      await client.query(
        `insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)`,
        [hash, entry.when],
      );
    }
    await client.query("commit");
    console.log(`Database ready. ${covered.length} migrations recorded as applied.`);
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
