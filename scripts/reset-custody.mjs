// DEV ONLY: clears the custody ledger of the demo database (opening imports, transfers, holders),
// the items those imports created, and the units/aliases learned from them, so the opening-balance
// test can start from scratch. Never run against production data.
// Usage: node scripts/reset-custody.mjs --yes
import { createClient } from "@supabase/supabase-js";

if (!process.argv.includes("--yes")) {
  console.error("This deletes the demo custody ledger. Re-run with --yes.");
  process.exit(1);
}
process.loadEnvFile(".env.local");
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const ALL = "00000000-0000-0000-0000-000000000000";
async function del(table, build = (q) => q.neq("id", ALL)) {
  const { error, count } = await build(sb.from(table).delete({ count: "exact" }));
  if (error) throw new Error(`${table}: ${error.message}`);
  console.log(`  ${table}: ${count ?? 0} removed`);
}
await del("transfer_lines");
// corrections reference the transfers they reverse: remove them first
await del("transfers", (q) => q.not("reverses_id", "is", null));
await del("transfers");
await del("opening_imports");
await del("holders");
await del("items", (q) => q.in("source", ["opening"]));
await del("units", (q) => q.not("name", "in", '("حبة","زوج","متر","لوح")'));
const { error } = await sb.from("units").update({ aliases: ["بالحبة", "حبه", "بالحبه"] }).eq("name", "حبة");
if (error) throw error;
console.log("✓ Custody ledger reset (seed units kept).");
