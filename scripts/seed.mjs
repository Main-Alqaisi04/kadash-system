// Demo data for local testing (npm run seed). Safe to run again: it creates what is missing
// and puts demo accounts back to their demo state (password, role, manager, active).
// Uses SUPABASE_SECRET_KEY from .env.local. Never run against production (Phase 12 removes demo data).
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");
  process.exit(1);
}
const sb = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

export const DEMO_PASSWORD = "Demo-2026!";
const EMAIL = (u) => `${u}@ops.internal`;

// username, full name, role key, manager username, department
const USERS = [
  ["admin", "مدير النظام", "admin", null, "الإدارة"],
  ["admin2", "أدمن ثاني", "admin", null, "الإدارة"],
  ["mgr.maint", "سامر (صيانة)", "mgr_maintenance", "admin", "الصيانة"],
  ["mgr.projects", "رامي (مشاريع)", "mgr_projects", "admin", "المشاريع"],
  ["mgr.warehouse", "خالد (مستودعات)", "mgr_warehouse", "admin", "المستودعات"],
  ["mgr.design", "ليلى (تصميم)", "mgr_design", "admin", "التصميم"],
  ["keeper", "يوسف", "warehouse_keeper", "mgr.warehouse", "المستودعات"],
  ["tools", "باسل", "tools_keeper", "mgr.warehouse", "المستودعات"],
  ["driver", "أحمد", "driver", "mgr.warehouse", "النقل"],
  ["driver2", "محمود", "driver_secondary", "mgr.warehouse", "النقل"],
  ["tech", "عمر", "maintenance_tech", "mgr.maint", "الصيانة"],
  ["engineer", "هاني", "engineer", "mgr.projects", "المشاريع"],
  ["special", "نور", "special", "mgr.projects", "المشاريع"],
];

// who appears in whose selection lists
const RECIPIENTS = [
  ["keeper", "deliver", ["driver", "driver2", "engineer", "tech"]],
  ["driver", "deliver", ["driver2", "engineer", "tech", "keeper"]],
  ["driver2", "deliver", ["engineer", "tech", "keeper"]],
  ["mgr.maint", "assign", ["tech"]],
];

function die(step, error) {
  console.error(`✗ ${step}: ${error?.message ?? error}`);
  process.exit(1);
}

async function findAuthUserByEmail(email) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) die("list auth users", error);
    const hit = data.users.find((u) => u.email === email);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

const { data: roles, error: rErr } = await sb.from("roles").select("id, key");
if (rErr) die("read roles", rErr);
const roleId = Object.fromEntries(roles.map((r) => [r.key, r.id]));

const { data: depts, error: dErr } = await sb.from("departments").select("id, name");
if (dErr) die("read departments", dErr);
const deptId = Object.fromEntries(depts.map((d) => [d.name, d.id]));

const idOf = {};
let created = 0;

// 1) Accounts + profiles
for (const [username, fullName, roleKey, , dept] of USERS) {
  const { data: existing } = await sb.from("users").select("id").eq("username", username).maybeSingle();
  let id = existing?.id;
  if (!id) {
    const { data, error } = await sb.auth.admin.createUser({
      email: EMAIL(username),
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: { username },
    });
    if (error) {
      const found = await findAuthUserByEmail(EMAIL(username));
      if (!found) die(`create ${username}`, error);
      id = found.id;
    } else {
      id = data.user.id;
      created++;
    }
  }
  // Back to the demo state: password, not banned.
  const { error: aErr } = await sb.auth.admin.updateUserById(id, { password: DEMO_PASSWORD, ban_duration: "none" });
  if (aErr) die(`reset ${username}`, aErr);

  const { error: pErr } = await sb.from("users").upsert(
    {
      id,
      username,
      full_name: fullName,
      role_id: roleId[roleKey],
      department_id: deptId[dept] ?? null,
      is_active: true,
      locked_until: null,
    },
    { onConflict: "id" },
  );
  if (pErr) die(`profile ${username}`, pErr);
  idOf[username] = id;
}

// 2) Reporting lines (managers first in USERS, so no cycles)
for (const [username, , , manager] of USERS) {
  if (!manager) {
    const { error } = await sb.from("reporting_lines").delete().eq("user_id", idOf[username]);
    if (error) die(`line ${username}`, error);
    continue;
  }
  const { error } = await sb
    .from("reporting_lines")
    .upsert({ user_id: idOf[username], manager_id: idOf[manager] }, { onConflict: "user_id" });
  if (error) die(`line ${username}`, error);
}

// 3) Selection lists
for (const [owner, context, list] of RECIPIENTS) {
  const rows = list.map((r) => ({ user_id: idOf[owner], recipient_id: idOf[r], context }));
  const { error } = await sb
    .from("allowed_recipients")
    .upsert(rows, { onConflict: "user_id,recipient_id,context", ignoreDuplicates: true });
  if (error) die(`recipients ${owner}`, error);
}

// 4) Two personal overrides, to see "مخصص" in the UI
{
  const { error: e1 } = await sb
    .from("user_screens")
    .upsert({ user_id: idOf.special, screen_key: "warehouse.stock", visible: true }, { onConflict: "user_id,screen_key" });
  if (e1) die("override special", e1);
  const { error: e2 } = await sb
    .from("user_permission_overrides")
    .upsert({ user_id: idOf.keeper, permission_key: "warehouse.export", granted: true }, { onConflict: "user_id,permission_key" });
  if (e2) die("override keeper", e2);
}

console.log(`✓ Seed done: ${USERS.length} demo accounts (${created} new). Password for all: ${DEMO_PASSWORD}`);
console.log("  Usernames: " + USERS.map((u) => u[0]).join(", "));
