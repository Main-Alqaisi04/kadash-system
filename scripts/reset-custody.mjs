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
// incidents and parent/reverse links point at transfers: detach them so the ledger can be emptied
{
  const a = await sb.from("incidents").update({ transfer_id: null }).not("transfer_id", "is", null);
  if (a.error) throw new Error("incidents: " + a.error.message);
  const b = await sb.from("transfers").update({ parent_id: null }).not("parent_id", "is", null);
  if (b.error) throw new Error("transfers.parent: " + b.error.message);
}
await del("transfers");
await del("opening_imports");
await del("holders");
// Every warehouse must keep its holder (V3: created with the warehouse). Deleting all holders used to leave none, so the next
// suite that looked one up crashed with a null id (the "phase B flake", which depended on which suite ran last).
{
  const { data: whs, error: e } = await sb.from("warehouses").select("id");
  if (e) throw new Error("warehouses: " + e.message);
  for (const w of whs ?? []) {
    const r = await sb.rpc("holder_for", { p_kind: "warehouse", p_ref: w.id, p_project: null });
    if (r.error) throw new Error("holder_for: " + r.error.message);
  }
  console.log(`  warehouse holders recreated: ${(whs ?? []).length}`);
}
await del("items", (q) => q.in("source", ["opening"]));
await del("units", (q) => q.not("name", "in", '("حبة","زوج","متر","لوح","كرتونة","ربع كرتونة","نص كرتونة","ربطة","لفة","طقم")'));
const { error } = await sb.from("units").update({ aliases: ["بالحبة", "حبه", "بالحبه"] }).eq("name", "حبة");
if (error) throw error;
console.log("✓ Custody ledger reset (seed units kept).");
