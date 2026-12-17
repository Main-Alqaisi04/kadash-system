// Demo data for local testing (npm run seed). Safe to run again: it creates what is missing
// and puts demo accounts back to their demo state (password, role, manager, active).
// Uses NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY from the shell or .env.local. Creates DEMO accounts with a known password: use scripts/create-admin.mjs (npm run create-admin) for a real first admin instead.
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

// .env.local is optional: on a new project set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in the shell (shell values win).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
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
  // Phase 2: project roles (invented names; the custody file's real names are never used)
  ["pm1", "وائل (مدير مشروع)", "project_manager", "mgr.projects", "المشاريع"],
  ["pm2", "زياد (مدير مشروع)", "project_manager", "mgr.projects", "المشاريع"],
  ["eng2", "طارق", "engineer", "pm1", "المشاريع"],
  ["eng3", "مازن", "engineer", "pm2", "المشاريع"],
  ["sup1", "فادي (مراقب)", "site_supervisor", "pm1", "المشاريع"],
  ["sup2", "جميل (مراقب)", "site_supervisor", "pm2", "المشاريع"],
  ["guard1", "صالح (حارس)", "guard", "pm1", "المشاريع"],
  ["guard2", "عادل (حارس)", "guard", "pm2", "المشاريع"],
  ["guard3", "منير (حارس)", "guard", "pm1", "المشاريع"],
  ["guard4", "حسن (حارس)", "guard", "pm2", "المشاريع"],
];

// Phase 2 structure. Memberships mirror the custody file's columns, so the opening import auto-maps.
const PROJECTS = [
  { name: "بركة 23", code: "BRK-23", manager: "pm1", members: ["eng2", "sup1", "guard1"] },
  { name: "بركة 24", code: "BRK-24", manager: "pm2", members: ["engineer", "sup2", "guard2"] },
  { name: "بركة 25", code: "BRK-25", manager: "pm1", members: ["eng2", "sup1", "guard3"] },
  { name: "بركة 26", code: "BRK-26", manager: "pm2", members: ["eng3", "sup2", "guard4"] },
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
      status: "active",
      locked_until: null,
    },
    { onConflict: "id" },
  );
  if (pErr) die(`profile ${username}`, pErr);
  // Round 2: exactly one role and one department, whatever a test added
  await sb.from("user_roles").upsert({ user_id: id, role_id: roleId[roleKey] }, { onConflict: "user_id,role_id" });
  await sb.from("user_roles").delete().eq("user_id", id).neq("role_id", roleId[roleKey]);
  const dq = sb.from("user_departments").delete().eq("user_id", id);
  await (deptId[dept] ? dq.neq("department_id", deptId[dept]) : dq);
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
    .upsert({ user_id: idOf[username], manager_id: idOf[manager] }, { onConflict: "user_id,manager_id" });
  if (error) die(`line ${username}`, error);
  await sb.from("reporting_lines").delete().eq("user_id", idOf[username]).neq("manager_id", idOf[manager]);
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

// 5) Phase 2: apartment models, projects, buildings, floors, apartments, team, contractors, warehouse, vehicle
async function upsert(table, rows, onConflict, select = "id") {
  const { data, error } = await sb.from(table).upsert(rows, { onConflict }).select(select);
  if (error) die(table, error);
  return data;
}
const types = await upsert("apartment_types", [
  { name: "نموذج أ", area: 120, rooms: 3, notes: "بيانات تجريبية" },
  { name: "نموذج ب", area: 150, rooms: 4, notes: "بيانات تجريبية" },
], "name", "id, name");
const typeId = Object.fromEntries(types.map((t) => [t.name, t.id]));

for (const p of PROJECTS) {
  const [proj] = await upsert("projects", [{ name: p.name, code: p.code, status: "active", manager_id: idOf[p.manager] }], "name");
  const [bld] = await upsert("buildings", [{ project_id: proj.id, name: "مبنى A" }], "project_id,name");
  for (const floor of [1, 2]) {
    const [fl] = await upsert("floors", [{ building_id: bld.id, number: floor }], "building_id,number");
    await upsert(
      "apartments",
      [1, 2].map((n) => ({ floor_id: fl.id, number: String(floor * 100 + n), apartment_type_id: typeId[n === 1 ? "نموذج أ" : "نموذج ب"] })),
      "floor_id,number",
    );
  }
  await upsert("user_projects", [p.manager, ...p.members].map((u) => ({ user_id: idOf[u], project_id: proj.id })), "user_id,project_id");
  await upsert("external_parties", [{ name: `مقاول ${p.name}`, kind: "contractor", project_id: proj.id, notes: "بيانات تجريبية" }], "kind,name");
}
await upsert("external_parties", [{ name: "مورد مواد البناء", kind: "supplier", notes: "بيانات تجريبية" }], "kind,name");
await upsert("warehouses", [{ name: "المستودع الرئيسي", location: "المقر", keeper_id: idOf.keeper, kind: "main" }], "name");
{
  // V3 R1-C: the main warehouse's responsible people (keeper, warehouse manager, tools keeper)
  const { data: mw } = await sb.from("warehouses").select("id").eq("name", "المستودع الرئيسي").single();
  await upsert("warehouse_keepers", ["keeper", "mgr.warehouse", "tools"].map((u) => ({ warehouse_id: mw.id, user_id: idOf[u] })), "warehouse_id,user_id");
}
await upsert("vehicles", [{ plate: "DEMO-101", name: "بيك أب (تجريبي)", driver_id: idOf.driver }], "plate");

// 6) A sample of our own items template, to test "استيراد من Excel" (invented items)
{
  const { existsSync, mkdirSync, writeFileSync } = await import("node:fs");
  const file = "scripts/seed-data/items-template-sample.xlsx";
  if (!existsSync(file)) {
    const XLSX = await import("xlsx");
    mkdirSync("scripts/seed-data", { recursive: true });
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ["الاسم", "النوع", "الفئة", "الوحدة", "الشكل", "المقاس", "ملاحظات"],
      ["إسمنت أسود", "مستهلكة", "بناء", "حبة", "كيس", "50 كغم", ""],
      ["رمل ناعم", "مستهلكة", "بناء", "حبة", "كيس", "25 كغم", ""],
      ["براغي جبس", "مستهلكة", "تشطيب", "حبة", "", "3.5×25", ""],
      ["سلك كهرباء 2.5 مم", "مستهلكة", "كهرباء", "متر", "لفة", "2.5 مم", ""],
      ["شريط لاصق عازل", "مستهلكة", "كهرباء", "حبة", "", "", ""],
    ]), "المواد");
    writeFileSync(file, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
  }
}

console.log(`✓ Phase 2: ${PROJECTS.length} projects (16 apartments), main warehouse, contractors, 1 vehicle`);
console.log(`✓ Seed done: ${USERS.length} demo accounts (${created} new). Password for all: ${DEMO_PASSWORD}`);
console.log("  Usernames: " + USERS.map((u) => u[0]).join(", "));
