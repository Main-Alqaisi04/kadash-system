// Round 2 checks (npm run rls:check). One function per step, each cleans up what it adds.
import { createClient } from "@supabase/supabase-js";

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

/** Step 2: several roles, several managers, several departments */
export async function r2UsersChecks({ service, as, ok, ids }) {
  console.log("Round 2 · users: roles, managers, departments");
  const role = async (key) => (await service.from("roles").select("id").eq("key", key).single()).data.id;
  const keeperRole = await role("warehouse_keeper");
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const d2 = await as("driver2");
  const admin = await as("admin");

  // ---- roles: the union
  const before = (await d2.rpc("get_me")).data;
  ok(before.role_keys.length === 1 && (await d2.rpc("has_perm", { p_key: "warehouse.edit" })).data === false, "a single-role driver has no warehouse.edit");
  const add = await admin.from("user_roles").insert({ user_id: ids.driver2, role_id: keeperRole });
  ok(!add.error, "the admin gives a second role", add.error?.message);
  const after = (await d2.rpc("get_me")).data;
  ok(after.role_keys.length === 2 && after.kind === "employee", "two employee roles: the main role is the first by role order", after.role_key);
  ok((await d2.rpc("has_perm", { p_key: "warehouse.edit" })).data === true, "permissions are the union: warehouse.edit from the second role");
  ok(after.role_screens["warehouse.stock"] === true || after.role_screens["warehouse.board"] === true, "screens are the union: the keeper screens appear");
  ok(after.role_name.includes("،"), "role_name joins both roles", after.role_name);
  const keepers = (await service.rpc("_keepers")).data ?? [];
  ok(keepers.includes(ids.driver2), "the second role counts for _keepers()");
  const dir = (await d2.rpc("directory")).data.find((u) => u.id === ids.driver2);
  ok(dir.role_name.includes("،"), "the directory shows both role names");
  ok(!!(await d2.from("user_roles").insert({ user_id: ids.driver2, role_id: await role("admin") })).error, "an employee cannot give himself a role");
  ok(((await anon.from("user_roles").select("id")).data ?? []).length === 0, "anonymous cannot read user_roles");
  const mgrRole = await role("mgr_warehouse");
  await admin.from("user_roles").insert({ user_id: ids.driver2, role_id: mgrRole });
  const kindNow = (await d2.rpc("get_me")).data;
  ok(kindNow.kind === "manager" && kindNow.role_key === "mgr_warehouse", "a manager role makes the main role the manager one", kindNow.role_key);
  await admin.from("user_roles").delete().eq("user_id", ids.driver2).eq("role_id", mgrRole);
  await admin.from("user_roles").delete().eq("user_id", ids.driver2).eq("role_id", keeperRole);
  const back = (await d2.rpc("get_me")).data;
  ok(back.role_keys.length === 1 && back.role_key === "driver_secondary" && (await d2.rpc("has_perm", { p_key: "warehouse.edit" })).data === false, "removing the extra roles restores the driver exactly");
  // the last admin cannot lose the admin role through user_roles either
  const adminRole = await role("admin");
  const otherAdmins = ((await service.from("users").select("id").eq("role_id", adminRole).eq("is_active", true)).data ?? []).length;
  if (otherAdmins === 2) {
    await service.from("users").update({ is_active: false }).eq("id", ids.admin2);
    const del = await service.from("user_roles").delete().eq("user_id", ids.admin).eq("role_id", adminRole);
    ok(!!del.error || (await service.from("users").select("role_id").eq("id", ids.admin).single()).data.role_id === adminRole, "the last active admin keeps the admin role");
    await service.from("users").update({ is_active: true }).eq("id", ids.admin2);
    await service.from("user_roles").upsert({ user_id: ids.admin, role_id: adminRole }, { onConflict: "user_id,role_id" });
  }
  const last = await service.from("user_roles").delete().eq("user_id", ids.driver2);
  ok((last.error?.message ?? "").includes("ROLE_REQUIRED"), "the last role of a person cannot be removed (no stale main role)", last.error?.message);
  // legacy writers (users.role_id) keep working: a direct change means one role
  await service.from("users").update({ role_id: keeperRole }).eq("id", ids.driver2);
  ok(((await service.from("user_roles").select("role_id").eq("user_id", ids.driver2)).data ?? []).length === 1, "writing users.role_id directly replaces the roles with that one");
  await service.from("users").update({ role_id: await role("driver_secondary") }).eq("id", ids.driver2);

  // ---- departments
  const depts = (await service.from("departments").select("id, name")).data ?? [];
  const mine = (await service.from("user_departments").select("department_id").eq("user_id", ids.tech)).data ?? [];
  const extra = depts.find((d) => !mine.some((m) => m.department_id === d.id));
  const mainBefore = (await service.from("users").select("department_id").eq("id", ids.tech).single()).data.department_id;
  const addD = await admin.from("user_departments").insert({ user_id: ids.tech, department_id: extra.id });
  ok(!addD.error, "a second department can be added", addD.error?.message);
  ok((await service.from("users").select("department_id").eq("id", ids.tech).single()).data.department_id === mainBefore, "the main department stays");
  const t = (await (await as("tech")).rpc("get_me")).data;
  ok((t.department ?? "").includes("،"), "get_me lists both departments");
  await admin.from("user_departments").delete().eq("user_id", ids.tech).eq("department_id", extra.id);

  // ---- managers: every one of them can evaluate
  const mm = ids["mgr.maint"], pm = ids.pm1;
  const rl = await admin.from("reporting_lines").insert({ user_id: ids.tech, manager_id: pm });
  ok(!rl.error, "a second direct manager can be added", rl.error?.message);
  ok(!!(await admin.from("reporting_lines").insert({ user_id: pm, manager_id: ids.tech })).error, "a cycle through the second manager is still refused");
  const tpl = (await admin.from("evaluation_templates").insert({ name: "فحصR2 فورم", scale: "0-10" }).select("id").single()).data;
  const crit = (await admin.from("evaluation_criteria").insert({ template_id: tpl.id, label: "الالتزام", weight: 1, stage: "1", sort: 0 }).select("id").single()).data;
  await admin.from("evaluation_templates").update({ status: "approved" }).eq("id", tpl.id);
  const send = await admin.rpc("send_cycle", { p_template: tpl.id, p_name: "فحصR2 دورة", p_starts: day(0), p_ends: day(30), p_mode: "custom", p_include: [ids.tech], p_exclude: [] });
  ok(!send.error, "a cycle is sent to a person with two managers", send.error?.message);
  const ev = (await service.from("evaluations").select("*").eq("cycle_id", send.data.cycle_id).single()).data;
  ok(ev.evaluator_ids.length === 2 && ev.evaluator_ids.includes(mm) && ev.evaluator_ids.includes(pm), "both managers are the evaluators");
  const tech = await as("tech");
  await tech.rpc("submit_stage", { p_eval: ev.id, p_scores: { [crit.id]: 7 }, p_comment: null });
  const open = async (u) => ((await service.from("tasks").select("id").eq("ref_id", ev.id).eq("assignee_id", u).eq("status", "open")).data ?? []).length;
  ok((await open(mm)) === 1 && (await open(pm)) === 1, "both managers get the task");
  const second = await as("pm1");
  const r = await second.rpc("submit_stage", { p_eval: ev.id, p_scores: { [crit.id]: 9 }, p_comment: null });
  ok(!r.error && r.data.status === "done", "the second manager can evaluate", r.error?.message);
  ok((await open(mm)) === 0 && (await open(pm)) === 0, "the first to submit closes the task for the other");
  ok((await service.from("evaluations").select("evaluator_id").eq("id", ev.id).single()).data.evaluator_id === pm, "the evaluator recorded is the one who submitted");
  const seen = async (c) => ((await c.from("evaluations").select("id").eq("id", ev.id)).data ?? []).length;
  ok((await seen(await as("mgr.maint"))) === 1 && (await seen(second)) === 1 && (await seen(await as("keeper"))) === 0, "both managers see it, an outsider does not");
  // cleanup
  await service.from("tasks").delete().eq("ref_id", ev.id);
  await service.from("evaluation_cycles").delete().eq("id", send.data.cycle_id);
  await service.from("evaluation_templates").delete().eq("id", tpl.id);
  await service.from("reporting_lines").delete().eq("user_id", ids.tech).eq("manager_id", pm);
  ok((await service.from("reporting_lines").select("id").eq("user_id", ids.tech)).data.length === 1, "back to one manager");
}

/** Step 4: براءة ذمة. A holder cannot be deactivated; all custody moves to someone else in one go. */
export async function r2ClearanceChecks({ service, as, ok, ids }) {
  console.log("Round 2 · clearance (براءة ذمة)");
  const admin = await as("admin");
  const unit = (await service.from("units").select("id").limit(1).single()).data.id;
  const item = (await service.from("items").upsert({ name: "فحصR2 مادة براءة", unit_id: unit, item_class: "tool", source: "manual" }, { onConflict: "normalized_name" }).select("id").single()).data.id;
  const holder = (await admin.rpc("holder_for", { p_kind: "user", p_ref: ids.driver2, p_project: null })).data;
  const fix = await admin.rpc("admin_correct", { p_holder: holder, p_item: item, p_cond: "used", p_delta: 3, p_reason: "فحصR2 براءة" });
  ok(!fix.error, "stock given to a driver for the test", fix.error?.message);
  const c = (await admin.rpc("person_clearance", { p_user: ids.driver2 })).data;
  ok(c.holdings.length === 1 && Number(c.holdings[0].qty) === 3, "person_clearance lists what he holds");
  ok(!!(await (await as("keeper")).rpc("person_clearance", { p_user: ids.driver2 })).error, "a keeper cannot read another person's clearance");
  const stop = await service.from("users").update({ is_active: false }).eq("id", ids.driver2);
  ok(stop.error?.message.includes("HAS_CUSTODY"), "the database refuses to deactivate a holder", stop.error?.message);
  const same = await admin.rpc("move_all_custody", { p_from: ids.driver2, p_to: ids.driver2 });
  ok(!!same.error, "moving to himself is refused");
  const mv = await admin.rpc("move_all_custody", { p_from: ids.driver2, p_to: ids.driver });
  ok(!mv.error && mv.data.docs === 1, "all custody moves to another person", mv.error?.message);
  const after = (await admin.rpc("person_clearance", { p_user: ids.driver2 })).data;
  ok(after.holdings.length === 0, "his clearance is now empty");
  const to = (await admin.rpc("person_clearance", { p_user: ids.driver })).data;
  ok(to.holdings.some((h) => Number(h.qty) >= 3), "the receiver now holds it");
  const stop2 = await service.from("users").update({ is_active: false }).eq("id", ids.driver2);
  ok(!stop2.error, "with a clean clearance he can be deactivated", stop2.error?.message);
  await service.from("users").update({ is_active: true }).eq("id", ids.driver2);
  // give it back so the suite leaves nothing behind
  await admin.rpc("admin_correct", { p_holder: (await admin.rpc("holder_for", { p_kind: "user", p_ref: ids.driver, p_project: null })).data, p_item: item, p_cond: "used", p_delta: -3, p_reason: "فحصR2 تنظيف" });
  // the item keeps its (zero-net) ledger lines, so it stays; restore-defaults removes items starting with فحص
}
