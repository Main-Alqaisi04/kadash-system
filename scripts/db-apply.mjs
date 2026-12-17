// Applies ALL migrations, in order, to the database in DATABASE_URL (a new project, e.g. production).
// DATABASE_URL is read from the shell environment ONLY (never from a file) and is never printed.
//   PowerShell:  $env:DATABASE_URL = "postgresql://..." ; npm run db:apply
//   bash:        DATABASE_URL="postgresql://..." npm run db:apply
// Safe to re-run: migrations that are already applied are skipped. Add --dry-run to only list them.
// Before the first run, enable the extensions listed in DEPLOY_STEPS.md (pg_cron, pg_net).
import { runMigrations } from "./lib/db-run.mjs";

const raw = process.env.DATABASE_URL;
if (!raw) {
  console.error("DATABASE_URL is not set in the shell environment. See the header of scripts/db-apply.mjs.");
  process.exit(1);
}
process.exit(runMigrations(raw, "DATABASE_URL", process.argv.includes("--dry-run")));
