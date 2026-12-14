// Phases 8 + 9 checks: urgent vs quiet notifications, quiet hours, the SLA check (once per level), mandatory approval before
// closing, History visibility and archive, resend rights, push subscriptions, impersonation audit.
// Uses invented "فحص8" data and restores the settings it touches.
export async function phase8Checks({ service, as, ok, ids }) {
  console.log("Phase 8+9: notifications, approvals, History, resend, impersonation");
  const admin = await as("admin");
  const keeper = await as("keeper");
  const driver = await as("driver");
  const mgrW = await as("mgr.warehouse");
  const mgrP = await as("mgr.projects");
  const started = new Date().toISOString();
  const err = (r) => r.error?.message ?? "";
  const unit = (await service.from("units").select("id").eq("name", "حبة").single()).data.id;
  const settingsBefore = {};
  for (const k of ["notifications", "approvals"]) settingsBefore[k] = (await service.from("settings").select("value").eq("key", k).single()).data.value;
  // the suite starts from "no approval step for incidents"; the real setting is restored at the end
  await service.from("settings").update({ value: { ...settingsBefore.approvals, ops: { ...settingsBefore.approvals.ops, incident: { ...settingsBefore.approvals.ops.incident, required: false } } } }).eq("key", "approvals");
  const setSetting = (key, value) => service.from("settings").update({ value }).eq("key", key);

  async function cleanup() {
    const items = ((await service.from("items").select("id").like("name", "فحص8%")).data ?? []).map((i) => i.id);
    const inc = items.length ? ((await service.from("incidents").select("id").in("item_id", items)).data ?? []).map((i) => i.id) : [];
    const none = "00000000-0000-0000-0000-000000000000";
    const cas = ((await service.from("close_approvals").select("id").in("ref_id", [...inc, none])).data ?? []).map((c) => c.id);
    await service.from("tasks").delete().in("ref_id", [...cas, none]);
    await service.from("close_approvals").delete().in("ref_id", [...inc, none]);
    await service.from("history_flags").delete().in("ref_id", [...inc, none]);
    await service.from("tasks").delete().in("ref_id", [...inc, none]);
    await service.from("tasks").delete().like("title", "فحص8%");
    await service.from("incidents").delete().in("id", [...inc, none]);
    if (items.length) await service.from("items").delete().in("id", items);
    await service.from("notifications").delete().gte("created_at", started);
    await service.from("push_subscriptions").delete().like("endpoint", "https://فحص8%");
    await service.from("impersonations").delete().gte("started_at", started);
  }
  await cleanup();
  const item = (await service.from("items").insert({ name: "فحص8 أداة", unit_id: unit, item_class: "asset", source: "manual" }).select("id").single()).data.id;
  const lastNotif = async (user, kind) => (await service.from("notifications").select("*").eq("user_id", user).eq("kind", kind).order("created_at", { ascending: false }).limit(1)).data?.[0];
  const notify = (user, sev, kind) => service.rpc("_notify", { p_user: user, p_sev: sev, p_kind: kind, p_title: "فحص8 " + kind, p_body: null, p_link: null });

  try {
    // ---------- urgent vs quiet, quiet hours ----------
    await notify(ids.driver, "info", "t8_info");
    await notify(ids.driver, "urgent", "t8_urgent");
    ok((await lastNotif(ids.driver, "t8_info")).push_due_at === null, "a normal notification is not pushed");
    const u1 = await lastNotif(ids.driver, "t8_urgent");
    ok(u1.push_due_at && new Date(u1.push_due_at) <= new Date(Date.now() + 5000), "an urgent notification is due for push at once");

    const hhmm = (d) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
    const quiet = { ...settingsBefore.notifications, tz: "Asia/Riyadh", quiet_from: hhmm(new Date(Date.now() - 3600e3)), quiet_to: hhmm(new Date(Date.now() + 3600e3)) };
    await setSetting("notifications", { ...quiet, urgent_overrides: true });
    await notify(ids.driver, "urgent", "t8_ov");
    ok(new Date((await lastNotif(ids.driver, "t8_ov")).push_due_at) <= new Date(Date.now() + 5000), "quiet hours: urgent still goes out when 'urgent overrides' is on");
    await setSetting("notifications", { ...quiet, urgent_overrides: false });
    await notify(ids.driver, "urgent", "t8_hold");
    ok(new Date((await lastNotif(ids.driver, "t8_hold")).push_due_at) > new Date(Date.now() + 30 * 60e3), "quiet hours: with override off, the push is held until they end");
    await setSetting("notifications", settingsBefore.notifications);

    // ---------- SLA check ----------
    const old = new Date(Date.now() - 3 * 86400e3).toISOString();
    const t = (await service.from("tasks").insert({ type: "maintenance", assignee_id: ids.tech, title: "فحص8 مهمة قديمة", created_at: old }).select("id").single()).data.id;
    const r1 = await service.rpc("sla_check");
    ok(!r1.error, "sla_check runs", err(r1));
    ok((await service.from("tasks").select("level").eq("id", t).single()).data.level === "late", "an old open task turns red (late)");
    const countLate = async () => ((await service.from("notifications").select("id").eq("user_id", ids.tech).eq("kind", "sla_late").like("title", "%فحص8 مهمة قديمة")).data ?? []).length;
    ok((await countLate()) === 1, "the assignee gets one urgent overdue notice");
    ok(!!(await lastNotif(ids["mgr.maint"], "sla_late")), "his manager is told as well");
    await service.rpc("sla_check");
    ok((await countLate()) === 1, "the second run does not repeat the notice");
    ok(!!(await tech_cannot_call(service, as)), "sla_check is not callable by users");

    // ---------- mandatory approval before closing ----------
    const mkInc = async () => (await keeper.rpc("create_incident", { p_kind: "lost", p_item: item, p_qty: 1, p_shape: null, p_size: null, p_occurred: null, p_reason: "ضاع", p_comment: "فحص8", p_photo: "incident-photos/x.jpg" })).data.id;
    const close = (c, id, note = "تم") => c.rpc("close_incident", { p_id: id, p_resolution: "no_action", p_holder: null, p_condition: null, p_note: note });
    const inc0 = await mkInc();
    ok(!(await close(mgrW, inc0)).error && (await service.from("incidents").select("status").eq("id", inc0).single()).data.status === "closed", "approval off: the manager closes directly");
    ok((await service.from("incidents").select("archived_at").eq("id", inc0).single()).data.archived_at, "a closed operation gets its archive date");

    await setSetting("approvals", { ...settingsBefore.approvals, ops: { ...settingsBefore.approvals.ops, incident: { required: true, approver: "manager", role_key: null } } });
    const inc1 = await mkInc();
    ok(!(await close(mgrW, inc1)).error, "approval on: the close request is accepted");
    ok((await service.from("incidents").select("status").eq("id", inc1).single()).data.status !== "closed", "...but the operation is NOT closed yet");
    const ap = (await service.from("close_approvals").select("id, status, approver_ids").eq("ref_id", inc1).single()).data;
    ok(ap?.status === "pending" && ap.approver_ids.includes(ids.admin), "a pending approval goes to the manager's manager");
    ok(((await service.from("tasks").select("id").eq("ref_id", ap.id).eq("assignee_id", ids.admin).eq("status", "open")).data ?? []).length === 1, "the approver gets an approval task");
    ok(err(await close(mgrW, inc1)).includes("APPROVAL_PENDING"), "asking again is refused while pending");
    ok(!!(await driver.rpc("decide_close", { p_id: ap.id, p_ok: true })).error, "a stranger cannot approve");
    ok(!!(await mgrW.rpc("decide_close", { p_id: ap.id, p_ok: true })).error, "the requester cannot approve his own request");
    ok(err(await admin.rpc("decide_close", { p_id: ap.id, p_ok: false })).includes("NOTE_REQUIRED"), "a rejection needs a reason");
    const dec = await admin.rpc("decide_close", { p_id: ap.id, p_ok: true });
    ok(!dec.error, "the approver approves", err(dec));
    ok((await service.from("incidents").select("status").eq("id", inc1).single()).data.status === "closed", "after approval the operation is closed");
    ok((await service.from("close_approvals").select("decided_by").eq("id", ap.id).single()).data.decided_by === ids.admin, "the decision is recorded under the approver");
    ok(((await service.from("tasks").select("id").eq("ref_id", ap.id).eq("status", "open")).data ?? []).length === 0, "the approval task is done");

    const inc2 = await mkInc();
    await close(mgrW, inc2);
    const ap2 = (await service.from("close_approvals").select("id").eq("ref_id", inc2).single()).data;
    ok(!(await admin.rpc("decide_close", { p_id: ap2.id, p_ok: false, p_note: "غير مكتمل" })).error, "rejecting with a reason works");
    ok((await service.from("incidents").select("status").eq("id", inc2).single()).data.status !== "closed", "a rejected close leaves the operation open");
    ok(!!(await lastNotif(ids["mgr.warehouse"], "close_rejected")), "the requester is told, urgently");
    const inc3 = await mkInc();
    ok(!(await close(admin, inc3)).error && (await service.from("incidents").select("status").eq("id", inc3).single()).data.status === "closed", "the admin is the approver: he closes directly");
    await setSetting("approvals", settingsBefore.approvals);

    // ---------- History ----------
    const hist = async (c, id) => ((await c.from("v_history").select("id, hidden").eq("kind", "incident").eq("id", id)).data ?? []);
    ok((await hist(admin, inc1)).length === 1, "History shows the closed operation to the admin");
    ok((await hist(mgrW, inc1)).length === 1, "...and to the manager of the team");
    ok((await hist(driver, inc1)).length === 0, "...but not to an unrelated employee");
    ok((await hist(admin, inc2)).length === 0, "an open operation is not in History");
    ok(!!(await mgrW.rpc("archive_history", { p_kind: "incident", p_id: inc1, p_on: true })).error, "only the admin archives");
    ok(!(await admin.rpc("archive_history", { p_kind: "incident", p_id: inc1, p_on: true })).error && (await hist(admin, inc1))[0].hidden === true, "the admin archives: the row is flagged, not deleted");
    ok(((await service.from("incidents").select("id").eq("id", inc1)).data ?? []).length === 1, "the archived operation still exists");

    // ---------- resend ----------
    const n = await lastNotif(ids.driver, "t8_urgent");
    ok(!(await admin.rpc("resend_notification", { p_id: n.id, p_user: ids.keeper })).error && !!(await lastNotif(ids.keeper, "t8_urgent"))?.resent_from, "the admin resends a notification to another user");
    ok(!!(await driver.rpc("resend_notification", { p_id: n.id, p_user: ids.keeper })).error, "an employee without the permission cannot");
    ok(!!(await mgrP.rpc("resend_task", { p_id: t, p_user: ids.driver })).error, "a manager cannot resend a task outside his team");
    const rt = await admin.rpc("resend_task", { p_id: t, p_user: ids.driver });
    ok(!rt.error && ((await service.from("tasks").select("id").eq("assignee_id", ids.driver).eq("title", "فحص8 مهمة قديمة")).data ?? []).length === 1, "the admin resends a task: the other user gets it");

    // ---------- push subscriptions ----------
    const sub = (uid) => ({ user_id: uid, endpoint: "https://فحص8/" + uid, p256dh: "k", auth: "a" });
    ok(!(await driver.from("push_subscriptions").insert(sub(ids.driver))).error, "a user saves his own push subscription");
    ok(!!(await driver.from("push_subscriptions").insert({ ...sub(ids.keeper), endpoint: "https://فحص8/x" })).error, "...not another user's");
    ok(((await keeper.from("push_subscriptions").select("id").like("endpoint", "https://فحص8%")).data ?? []).length === 0, "others cannot read it");

    // ---------- impersonation ----------
    ok(!!(await mgrW.rpc("impersonation_start", { p_target: ids.keeper })).error, "only an admin can enter as a user");
    ok(!!(await admin.rpc("impersonation_start", { p_target: ids.admin2 })).error, "an admin cannot enter as another admin");
    ok(!(await admin.rpc("impersonation_start", { p_target: ids.keeper })).error, "the admin enters as the keeper");
    const inc4 = await mkInc();
    const row = (await service.from("audit_log").select("actor_id, impersonator_id").eq("table_name", "incidents").eq("record_id", inc4).eq("action", "insert").single()).data;
    ok(row?.actor_id === ids.keeper && row?.impersonator_id === ids.admin, "an action inside the session is logged under the user AND the admin behind it");
    await admin.rpc("impersonation_end", { p_target: ids.keeper });
    const inc5 = await mkInc();
    ok((await service.from("audit_log").select("impersonator_id").eq("table_name", "incidents").eq("record_id", inc5).eq("action", "insert").single()).data.impersonator_id === null, "after leaving, actions are logged normally");
    const ev = ((await service.from("audit_log").select("action").eq("actor_id", ids.admin).eq("target_user_id", ids.keeper).in("action", ["impersonate_start", "impersonate_end"]).gte("created_at", started)).data ?? []).map((r) => r.action).sort();
    ok(ev.join() === "impersonate_end,impersonate_start", "entering and leaving are both logged");
  } finally {
    await setSetting("notifications", settingsBefore.notifications);
    await setSetting("approvals", settingsBefore.approvals);
    await cleanup();
  }
}

async function tech_cannot_call(service, as) {
  const tech = await as("tech");
  return (await tech.rpc("sla_check")).error;
}
