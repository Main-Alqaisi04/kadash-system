// Shared by db:push (URL from .env.local) and db:apply (URL from the shell). Runs the Supabase CLI against a
// connection string passed as an argument only (no shell) and never prints it.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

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

/** Applies every migration in supabase/migrations in order (already applied ones are skipped) to the database at `raw`. */
export function runMigrations(raw, label, dry = false) {
  const url = normalize(raw);
  const cli = createRequire(import.meta.url).resolve("supabase/dist/supabase.js");
  const args = [cli, "db", "push", `--remote=${url}`, "--include-all", "--yes", "--agent", "no"];
  if (dry) args.push("--dry-run");
  const res = spawnSync(process.execPath, args, { stdio: ["inherit", "pipe", "pipe"], encoding: "utf8" });
  // Mask the connection string if the CLI ever echoes it.
  const mask = (s) =>
    (s ?? "").split(url).join(`<${label}>`).split(raw).join(`<${label}>`).replace(/postgres(ql)?:\/\/[^\s"']+/g, "postgresql://<hidden>");
  process.stdout.write(mask(res.stdout));
  process.stderr.write(mask(res.stderr));
  if (res.error) console.error(res.error.message);
  return res.status ?? 1;
}
