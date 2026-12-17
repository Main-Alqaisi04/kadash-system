// RLS + guard checks for Phases 1-2 (npm run rls:check). Signs in as demo users and asserts
// what each can read and write. Run `npm run seed` first. Leaves the data as it found it.
import { fixesR1Checks } from "./lib/rls-fixes-r1.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { phase2Checks } from "./lib/rls-phase2.mjs";
import { phase3Checks } from "./lib/rls-phase3.mjs";
import { phase4Checks } from "./lib/rls-phase4.mjs";
import { phase6Checks } from "./lib/rls-phase6.mjs";
import { phase7Checks } from "./lib/rls-phase7.mjs";
import { phase8Checks } from "./lib/rls-phase8.mjs";
import { v3r1Checks } from "./lib/rls-v3r1.mjs";
import { r2UsersChecks, r2ClearanceChecks, r2SecurityChecks } from "./lib/rls-r2.mjs";

process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const PASSWORD = "Demo-2026!";
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(URL_, SECRET, opts);

let failed = 0;
function ok(cond, label, extra = "") {
  if (cond) console.log(`  ✓ ${label}`);
  else {
    failed++;
    console.log(`  ✗ ${label} ${extra}`);
  }
}

async function as(username) {
  const c = createClient(URL_, PUB, opts);
  const { error } = await c.auth.signInWithPassword({ email: `${username}@ops.internal`, password: PASSWORD });
  if (error) throw new Error(`login ${username}: ${error.message}`);
  return c;
}

const ids = Object.fromEntries(((await service.from("users").select("id, username")).data ?? []).map((u) => [u.username, u.id]));

console.log("Registry vs database");
{
  const nav = readFileSync("src/lib/nav.ts", "utf8");
  const navKeys = new Set([...nav.matchAll(/key: "([a-z_]+\.[a-z_]+)", group/g)].map((m) => m[1]));
  const { data: rs } = await service.from("role_screens").select("screen_key");
  const unknown = [...new Set(rs.map((r) => r.screen_key))].filter((k) => !navKeys.has(k));
  ok(unknown.length === 0, `every role_screens key exists in nav.ts (${navKeys.size} screens)`, unknown.join(","));
  const { count } = await service.from("permissions").select("*", { count: "exact", head: true });
  ok(count === 38, `38 permissions in DB (got ${count})`);
}

console.log("Anonymous");
{
  const anon = createClient(URL_, PUB, opts);
  const r = await anon.from("users").select("id");
  ok(r.error || (r.data ?? []).length === 0, "anon cannot read users");
  const s = await anon.from("settings").select("key");
  ok(s.error || (s.data ?? []).length === 0, "anon cannot read settings");
}

console.log("Employee (driver)");
{
  const c = await as("driver");
  const u = await c.from("users").select("id");
  ok(u.data?.length === 1 && u.data[0].id === ids.driver, "reads only himself", JSON.stringify(u.data?.length));
  const upd = await c.from("users").update({ full_name: "x" }).eq("id", ids.driver).select();
  ok((upd.data ?? []).length === 0, "cannot edit his own profile row");
  const st = await c.from("settings").update({ value: {} }).eq("key", "incidents").select();
  ok((st.data ?? []).length === 0, "cannot write settings");
  const ins = await c.from("roles").insert({ key: "hack", name_ar: "هاك", kind: "admin" });
  ok(!!ins.error, "cannot create roles");
  const a = await c.from("audit_log").select("id").limit(1);
  ok((a.data ?? []).length === 0, "cannot read the audit log");
  const unlock = await c.rpc("admin_unlock_user", { p_user: ids.special });
  ok(!!unlock.error, "cannot call admin RPCs");
  const dir = await c.rpc("directory");
  ok(dir.data?.length >= 13 && !("phone" in (dir.data?.[0] ?? {})), "directory gives names only (no phone)");
  const me = await c.rpc("get_me");
  ok(me.data?.kind === "employee" && me.data?.session_ok === true, "get_me works and session is alive");
  const p1 = await c.rpc("has_perm", { p_key: "warehouse.view" });
  ok(p1.data === false, "driver has no warehouse.view");
  const lines = await c.from("reporting_lines").select("user_id");
  ok(lines.data?.length === 1, "reads only his own reporting line");
}

console.log("Screen placement (Phase 1.5)");
{
  const a = await as("admin");
  const me = (await a.rpc("get_me")).data;
  ok(me?.role_placement?.["admin.users"] === "main" && me?.role_placement?.["warehouse.receive"] === "more",
    "get_me returns the admin role placement (users=main, receive=more)");
  const m = (await (await as("mgr.warehouse")).rpc("get_me")).data;
  ok(m?.role_placement?.["warehouse.receive"] === "main" && m?.role_placement?.["projects.tools"] === "more",
    "mgr_warehouse: receive in menu, tools in المزيد");
  const d = await as("driver");
  const w1 = await d.from("role_screens").update({ placement: "more" }).neq("screen_key", "").select();
  ok((w1.data ?? []).length === 0, "employee cannot change role placement");
  const w2 = await d.from("user_screens").insert({ user_id: ids.driver, screen_key: "tasks.mine", placement: "more" });
  ok(!!w2.error, "employee cannot write his own screen overrides");
  const bad = await a.from("role_screens").update({ placement: "side" }).eq("screen_key", "admin.users").select();
  ok(!!bad.error, "placement only accepts main / more");
}

console.log("Employee with override (keeper)");
{
  const c = await as("keeper");
  const p = await c.rpc("has_perm", { p_key: "warehouse.export" });
  ok(p.data === true, "override grants warehouse.export");
  const p2 = await c.rpc("has_perm", { p_key: "warehouse.approve" });
  ok(p2.data === false, "role default: no warehouse.approve");
}

console.log("Manager (mgr.warehouse)");
{
  const c = await as("mgr.warehouse");
  const u = await c.from("users").select("username");
  const names = (u.data ?? []).map((x) => x.username).sort();
  ok(
    JSON.stringify(names) === JSON.stringify(["driver", "driver2", "keeper", "mgr.warehouse", "tools"]),
    "reads himself + his team only",
    names.join(","),
  );
  const upd = await c.from("users").update({ phone: "1" }).eq("id", ids.keeper).select();
  ok((upd.data ?? []).length === 0, "cannot edit team members (admin only)");
}

console.log("Recursive team (admin is above mgr.warehouse → keeper)");
{
  const r = await service.rpc("team_of", { p_manager: ids.admin });
  const team = (r.data ?? []).map(String);
  ok(team.includes(ids.keeper) && team.includes(ids["mgr.warehouse"]), "team_of(admin) includes indirect members");
}

console.log("Admin");
{
  const c = await as("admin");
  const u = await c.from("users").select("id");
  ok(u.data?.length >= 13, `reads all users (${u.data?.length})`);
  const a = await c.from("audit_log").select("id").limit(1);
  ok((a.data ?? []).length === 1, "reads the audit log");

  // Reporting cycle guard
  const cyc = await c.from("reporting_lines").update({ manager_id: ids.keeper }).eq("user_id", ids["mgr.warehouse"]);
  ok(cyc.error?.message?.includes("REPORTING_CYCLE"), "refuses a manager loop", cyc.error?.message);

  // Last admin guard
  const d1 = await c.from("users").update({ is_active: false }).eq("id", ids.admin2);
  ok(!d1.error, "can deactivate admin2 while admin is active", d1.error?.message);
  const d2 = await c.from("users").update({ is_active: false }).eq("id", ids.admin);
  ok(d2.error?.message?.includes("LAST_ADMIN"), "refuses to deactivate the last active admin", d2.error?.message);
  const empRole = (await service.from("roles").select("id").eq("key", "driver").single()).data.id;
  const d3 = await c.from("users").update({ role_id: empRole }).eq("id", ids.admin);
  ok(d3.error?.message?.includes("LAST_ADMIN"), "refuses to demote the last active admin", d3.error?.message);
  const back = await c.from("users").update({ is_active: true }).eq("id", ids.admin2);
  ok(!back.error, "re-activates admin2");

  // Revert from the audit log
  const before = (await c.from("settings").select("value").eq("key", "evaluation").single()).data.value;
  await c.from("settings").update({ value: { default_cycle: "monthly" } }).eq("key", "evaluation");
  const row = (
    await c.from("audit_log").select("id").eq("table_name", "settings").eq("action", "update").order("seq", { ascending: false }).limit(1).single()
  ).data;
  const rv = await c.rpc("revert_audit", { p_audit: row.id, p_reason: "اختبار" });
  ok(!rv.error, "revert_audit runs", rv.error?.message);
  const after = (await c.from("settings").select("value").eq("key", "evaluation").single()).data.value;
  ok(JSON.stringify(after) === JSON.stringify(before), "setting restored by revert");
  const again = await c.rpc("revert_audit", { p_audit: row.id, p_reason: "مرة ثانية" });
  ok(again.error?.message?.includes("ALREADY_REVERTED"), "cannot revert twice");
}

console.log("Lockout (special)");
{
  let lockedUntil = null;
  for (let i = 0; i < 10; i++) {
    const r = await service.rpc("register_failed_login", { p_username: "special" });
    lockedUntil = r.data ?? lockedUntil;
  }
  ok(!!lockedUntil, "locks after 10 failures");
  const pre = await service.rpc("login_precheck", { p_username: "special" });
  ok(!!pre.data?.[0]?.locked_until, "precheck reports the lock");
  const c = await as("admin");
  const un = await c.rpc("admin_unlock_user", { p_user: ids.special });
  ok(!un.error, "admin unlocks", un.error?.message);
  const pre2 = await service.rpc("login_precheck", { p_username: "special" });
  ok(!pre2.data?.[0]?.locked_until, "lock cleared");
  const anonCall = await createClient(URL_, PUB, opts).rpc("register_failed_login", { p_username: "special" });
  ok(!!anonCall.error, "login RPCs are not callable with the public key");
}

await phase2Checks({ service, as, ok, ids });
await phase3Checks({ service, as, ok, ids });
await phase4Checks({ service, as, ok, ids });
await phase6Checks({ service, as, ok, ids });
await phase7Checks({ service, as, ok, ids });
await phase8Checks({ service, as, ok, ids });
await v3r1Checks({ service, as, ok, ids });
await fixesR1Checks({ service, as, ok, ids });
await r2UsersChecks({ service, as, ok, ids });
await r2ClearanceChecks({ service, as, ok, ids });
await r2SecurityChecks({ service, as, ok, ids });

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll RLS checks passed ✓");
process.exit(failed ? 1 : 0);
