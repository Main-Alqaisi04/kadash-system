// DEV ONLY: puts the demo database back to a clean default state after tests:
// approvals settings = migration defaults, leftover test requests/tasks/notifications/incidents/tickets removed,
// demo accounts and passwords restored (via seed). Does NOT touch the custody ledger (see reset-custody.mjs).
// Usage: node scripts/restore-defaults.mjs [--no-seed]   (also importable: restoreDefaults())
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export async function restoreDefaults({ seed = true } = {}) {
  process.loadEnvFile(".env.local");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const ALL = "00000000-0000-0000-0000-000000000000";
  // approvals default comes straight from migration 0003 so it cannot drift
  const sql = readFileSync(new URL("../supabase/migrations/0003_reference_data.sql", import.meta.url), "utf8");
  const m = sql.match(/\('approvals', '(\{[\s\S]*?\})'::jsonb\)/);
  if (m) await sb.from("settings").update({ value: JSON.parse(m[1]) }).eq("key", "approvals");
  await sb.from("settings").update({ value: { block_over_balance: false } }).eq("key", "custody");
  // children first; a table that does not exist or is still referenced is skipped quietly
  const order = ["message_recipients", "admin_messages", "close_approvals", "history_flags", "tasks", "notifications", "material_request_lines", "material_requests", "incident_photos", "incidents", "ticket_events", "maintenance_photos", "maintenance_tickets"];
  for (const t of order) {
    const { error } = await sb.from(t).delete().neq("id", ALL);
    if (error && !/does not exist|schema cache|Could not find/.test(error.message)) console.log(`  (skipped ${t}: ${error.message})`);
  }
  // invented test items (names start with "فحص") that a suite left behind; skipped quietly if a movement still uses one
  await sb.from("items").delete().like("name", "فحص%");
  if (seed) execFileSync(process.execPath, ["scripts/seed.mjs"], { stdio: "ignore" });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await restoreDefaults({ seed: !process.argv.includes("--no-seed") });
  console.log("✓ Demo defaults restored.");
}
