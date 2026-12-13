// Applies supabase/migrations/*.sql to the database in SUPABASE_DB_URL (from .env.local).
// Usage: npm run db:push         (apply pending migrations)
//        npm run db:dry          (show what would be applied)
// The connection string is passed to the CLI as an argument only (no shell) and never printed.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const raw = process.env.SUPABASE_DB_URL;
if (!raw) {
  console.error("SUPABASE_DB_URL is missing in .env.local");
  process.exit(1);
}

// Supabase shows the password unencoded; characters like "/" or "#" break URL parsing.
// Re-encode the user and password parts (idempotent for already-encoded values).
function normalize(u) {
  const m = u.match(/^(\w+:\/\/)([^:]*):(.*)@([^@/]+\/.*)$/);
  if (!m) return u;
  const enc = (s) => encodeURIComponent(safeDecode(s));
  return `${m[1]}${enc(m[2])}:${enc(m[3])}@${m[4]}`;
}
function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
const url = normalize(raw);

const dry = process.argv.includes("--dry-run");
const cli = createRequire(import.meta.url).resolve("supabase/dist/supabase.js");
const args = [cli, "db", "push", `--remote=${url}`, "--include-all", "--yes", "--agent", "no"];
if (dry) args.push("--dry-run");

const res = spawnSync(process.execPath, args, { stdio: ["inherit", "pipe", "pipe"], encoding: "utf8" });

// Mask the connection string if the CLI ever echoes it.
const mask = (s) =>
  (s ?? "")
    .split(url)
    .join("<SUPABASE_DB_URL>")
    .split(raw)
    .join("<SUPABASE_DB_URL>")
    .replace(/postgres(ql)?:\/\/[^\s"']+/g, "postgresql://<hidden>");
process.stdout.write(mask(res.stdout));
process.stderr.write(mask(res.stderr));
if (res.error) console.error(res.error.message);
process.exit(res.status ?? 1);
