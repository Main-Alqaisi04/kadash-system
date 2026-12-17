// Applies supabase/migrations/*.sql to the database in SUPABASE_DB_URL (from .env.local).
// Usage: npm run db:push         (apply pending migrations)
//        npm run db:dry          (show what would be applied)
// The connection string is passed to the CLI as an argument only (no shell) and never printed.
import { existsSync } from "node:fs";
import { runMigrations } from "./lib/db-run.mjs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const raw = process.env.SUPABASE_DB_URL;
if (!raw) {
  console.error("SUPABASE_DB_URL is missing in .env.local");
  process.exit(1);
}
process.exit(runMigrations(raw, "SUPABASE_DB_URL", process.argv.includes("--dry-run")));
