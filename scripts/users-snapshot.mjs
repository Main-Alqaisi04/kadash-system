// Dev check: records every user's role, managers, departments and effective screens/permissions (via get_me).
// node scripts/users-snapshot.mjs out.json   (before and after a migration, then compare with --diff a.json b.json)
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (process.argv[2] === "--diff") {
  const a = JSON.parse(readFileSync(process.argv[3], "utf8"));
  const b = JSON.parse(readFileSync(process.argv[4], "utf8"));
  let diff = 0;
  for (const u of Object.keys(a)) {
    for (const k of Object.keys(a[u])) {
      if (JSON.stringify(a[u][k]) !== JSON.stringify(b[u]?.[k])) { diff++; console.log(`DIFF ${u}.${k}`, JSON.stringify(a[u][k])?.slice(0, 120), "→", JSON.stringify(b[u]?.[k])?.slice(0, 120)); }
    }
  }
  console.log(diff === 0 ? `0 differences in ${Object.keys(a).length} users` : `${diff} differences`);
  process.exit(diff ? 1 : 0);
}

process.loadEnvFile(".env.local");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, opts);
const users = (await service.from("users").select("id, username, role_id, department_id, is_active")).data ?? [];
const lines = (await service.from("reporting_lines").select("user_id, manager_id")).data ?? [];
const out = {};
for (const u of users) {
  const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, opts);
  let error;
  for (let i = 0; i < 6; i++) {
    ({ error } = await c.auth.signInWithPassword({ email: `${u.username}@ops.internal`, password: "Demo-2026!" }));
    if (!error) break;
    await new Promise((r) => setTimeout(r, 4000));
  }
  let me = null;
  if (!error) me = (await c.rpc("get_me")).data;
  const keep = ["kind", "role_key", "role_screens", "role_placement", "role_order", "role_perms", "user_perms", "user_screens", "nav_mode", "is_keeper", "dash_default", "department", "manager_name", "is_active"];
  out[u.username] = {
    role_id: u.role_id, department_id: u.department_id,
    managers: lines.filter((l) => l.user_id === u.id).map((l) => l.manager_id).sort(),
    ...(me ? Object.fromEntries(keep.map((k) => [k, me[k]])) : { me: "no login" }),
  };
  if (me?.role_perms) out[u.username].role_perms = [...me.role_perms].sort();
  const dir = (await c.rpc("directory")).data;
  if (dir) out[u.username].directory_len = dir.length;
}
writeFileSync(process.argv[2] ?? "snapshot.json", JSON.stringify(out, null, 1));
console.log(`snapshot of ${Object.keys(out).length} users`);
