/**
 * Applies the migrations a database does not have yet. The API container runs
 * this before it starts, so the tables always match the deployed code.
 *
 * On a PC use `pnpm db:migrate`, which does the same through drizzle-kit.
 */
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)),
  });
  console.log("Database migrations are up to date.");
} finally {
  await pool.end();
}
