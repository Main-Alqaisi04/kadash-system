// Phase 6 + 11 checks: portal tables closed to the public, ticket visibility, assignment, the technician steps
// (photos required, materials leave custody), apartment matching, one active link, daily limit, ratings.
// Uses invented "فحص6" data and removes exactly what it created.
import { createClient } from "@supabase/supabase-js";

export async function phase6Checks({ service, as, ok, ids }) {
  console.log("Phase 6+11: maintenance tickets and the customer portal");
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const admin = await as("admin");
  const mgr = await as("mgr.maint");
  const tech = await as("tech");
  const driver = await as("driver");
  const keeper = await as("keeper");
  const eng = await as("engineer");
  const started = new Date().toISOString();
  const err = (r) => r.error?.message ?? "";
  const unit = (await service.from("units").select("id").eq("name", "حبة").single()).data.id;
  const wh = (await service.from("warehouses").select("id").eq("name", "المستودع الرئيسي").single()).data.id;
  const proj = (await service.from("projects").select("id").eq("name", "بركة 24").single()).data.id;
  const apts = (await service.from("apartments").select("id, number, floors!inner(buildings!inner(project_id))")).data ?? [];
  const inProj = apts.filter((a) => a.floors.buildings.project_id === proj);
  const counts = new Map();
  for (const a of inProj) counts.set(a.number, (counts.get(a.number) ?? 0) + 1);
  const uniq = inProj.find((a) => counts.get(a.number) === 1);
  const IP = "test6-ip-" + Date.now();
  const hashA = "test6-link-" + Date.now();

  // a real active link would block the "one active link" test: switch it off for the run and back on after
  const realActive = ((await service.from("portal_links").select("id").eq("active", true).not("token_hash", "like", "test6-link-%")).data ?? []).map((l) => l.id);
  if (realActive.length) await service.from("portal_links").update({ active: false }).in("id", realActive);

  async function cleanup() {
    const links = ((await service.from("portal_links").select("id").like("token_hash", "test6-link-%")).data ?? []).map((l) => l.id);
    const z = "00000000-0000-0000-0000-000000000000";
    const tks = ((await service.from("maintenance_tickets").select("id").in("link_id", [...links, z])).data ?? []).map((t) => t.id);
    const items = ((await service.from("items").select("id").like("name", "فحص6%")).data ?? []).map((i) => i.id);
    const tr = [...new Set(((await service.from("transfer_lines").select("transfer_id").in("item_id", [...items, z])).data ?? []).map((l) => l.transfer_id))];
    await service.from("customer_feedback").delete().in("link_id", [...links, z]);
    await service.from("tasks").delete().in("ref_id", [...tks, ...tr, z]);
    if (tr.length) {
      await service.from("transfer_lines").delete().in("transfer_id", tr);
      await service.from("transfers").delete().in("id", tr);
    }
    await service.from("maintenance_tickets").delete().in("id", [...tks, z]);
    await service.from("portal_submissions").delete().like("ip_hash", "test6-ip-%");
    await service.from("portal_links").delete().in("id", [...links, z]);
    if (realActive.length) await service.from("portal_links").update({ active: true }).in("id", realActive);
    await service.from("items").delete().in("id", [...items, z]);
    await service.from("notifications").delete().gte("created_at", started);
  }
  await cleanup();
  if (realActive.length) await service.from("portal_links").update({ active: false }).in("id", realActive);
  let link;
  try {
    // ---- public access is closed
    for (const t of ["maintenance_tickets", "ticket_events", "ticket_photos", "customer_feedback", "portal_links", "portal_submissions", "feedback_criteria"]) {
      const r = await anon.from(t).select("id").limit(1);
      ok(!!r.error || (r.data ?? []).length === 0, `anonymous cannot read ${t}`);
    }
    const aw = await anon.rpc("portal_submit_ticket", { p_link: "00000000-0000-0000-0000-000000000000", p_name: "x", p_phone: "0500000000", p_project: proj, p_apt_no: "1", p_address: null, p_problem: "x", p_desc: "x", p_ip: IP, p_device: null });
    ok(!!aw.error, "anonymous cannot call the portal functions directly (only the server does)");
    ok(!!(await driver.rpc("portal_submit_ticket", { p_link: "00000000-0000-0000-0000-000000000000", p_name: "x", p_phone: "0500000000", p_project: proj, p_apt_no: "1", p_address: null, p_problem: "x", p_desc: "x", p_ip: IP, p_device: null })).error, "a signed-in employee cannot either");

    // ---- links
    const linkRes = await service.from("portal_links").insert({ token_hash: hashA, active: true }).select("id").single();
    if (linkRes.error) console.log("  (link insert error:", linkRes.error.message, JSON.stringify((await service.from("portal_links").select("id,active,token_hash").eq("active", true)).data) + ")");
    link = linkRes.data;
    const second = await service.from("portal_links").insert({ token_hash: hashA + "b", active: true });
    ok(!!second.error, "only one active link at a time");
    ok(!(await service.from("portal_links").update({ active: false, revoked_at: new Date().toISOString() }).eq("id", link.id)).error && !(await service.from("portal_links").update({ active: true, revoked_at: null }).eq("id", link.id)).error, "a link can be revoked and re-activated by the server");

    ok(!!(await mgr.from("portal_links").update({ active: false }).eq("id", link.id)).error || ((await service.from("portal_links").select("active").eq("id", link.id).single()).data.active === true), "only the admin can change portal links");
    // ---- requests, matching, limit
    const submit = (extra = {}) => service.rpc("portal_submit_ticket", { p_link: link.id, p_name: "زبون تجريبي", p_phone: "٠٥٠١٢٣٤٥٦٧", p_project: proj, p_apt_no: uniq?.number ?? "ZZ9", p_address: "قرب المسجد", p_problem: "كهرباء", p_desc: "فحص6 لا يوجد تيار", p_ip: IP, p_device: null, ...extra });
    const t1 = await submit();
    ok(!t1.error && t1.data.ticket_no.startsWith("TKT-"), "portal request creates a ticket number", t1.error?.message);
    ok(!uniq || t1.data.matched === true, "apartment matched by project + number");
    const t2 = await submit({ p_apt_no: "ZZ9" });
    const row2 = (await service.from("maintenance_tickets").select("match_status").eq("id", t2.data.id).single()).data;
    ok(row2.match_status === "unmatched", "unknown apartment number is flagged unmatched");
    ok(err(await submit({ p_phone: "12" })).includes("PHONE_REQUIRED"), "phone is required");
    ok(err(await submit({ p_link: "00000000-0000-0000-0000-000000000000", p_ip: "test6-ip-x" })).includes("LINK_INVALID"), "an unknown link is refused");
    for (let i = 0; i < 3; i++) await submit();
    ok(err(await submit()).includes("DAILY_LIMIT"), "the 6th request from one address in a day is refused");

    // ---- visibility and assignment
    const id1 = t1.data.id;
    ok(((await mgr.from("maintenance_tickets").select("id").eq("id", id1)).data ?? []).length === 1, "the maintenance manager sees portal tickets");
    ok(((await admin.from("maintenance_tickets").select("id").eq("id", id1)).data ?? []).length === 1, "the admin sees them");
    ok(((await tech.from("maintenance_tickets").select("id").eq("id", id1)).data ?? []).length === 0, "the technician does not see unassigned tickets");
    ok(((await driver.from("maintenance_tickets").select("id")).data ?? []).length === 0, "an unrelated employee sees no tickets");
    ok(!!(await tech.rpc("assign_ticket", { p_id: id1, p_user: ids.tech, p_notes: "x" })).error, "a technician cannot assign");
    ok(!!(await driver.rpc("staff_list", { p_all: false })).error, "staff list is for the maintenance manager and admin");
    const staff = await mgr.rpc("staff_list", { p_all: false });
    ok((staff.data ?? []).some((u) => u.id === ids.tech) && !(staff.data ?? []).some((u) => u.id === ids.driver), "maintenance list holds technicians only");
    ok((((await mgr.rpc("staff_list", { p_all: true })).data) ?? []).some((u) => u.id === ids.driver), "the all-employees list holds everyone");
    ok(!(await mgr.rpc("assign_ticket", { p_id: id1, p_user: ids.tech, p_notes: "تعليمات" })).error, "the manager assigns the ticket");
    ok(((await tech.from("maintenance_tickets").select("id").eq("id", id1)).data ?? []).length === 1, "the technician now sees it");
    ok(((await service.from("tasks").select("id").eq("assignee_id", ids.tech).eq("ref_id", id1).eq("status", "open")).data ?? []).length === 1, "a maintenance task is created for him");
    ok(!(await mgr.rpc("link_ticket_apartment", { p_id: t2.data.id, p_apartment: (uniq ?? inProj[0]).id })).error, "the manager links the unmatched ticket by hand");
    ok((await service.from("maintenance_tickets").select("match_status").eq("id", t2.data.id).single()).data.match_status === "linked", "status becomes linked");

    // ---- technician steps
    ok(!!(await driver.rpc("start_ticket", { p_id: id1 })).error, "only the assigned technician starts it");
    ok(!(await tech.rpc("start_ticket", { p_id: id1 })).error, "technician: وصلت وبدأت الصيانة");
    ok(err(await tech.rpc("complete_ticket", { p_id: id1, p_summary: "تم", p_materials: [] })).includes("PHOTOS_REQUIRED"), "completion needs before and after photos");
    await tech.rpc("add_ticket_photo", { p_id: id1, p_kind: "before", p_path: "ticket/test6-before.jpg" });
    ok(err(await tech.rpc("complete_ticket", { p_id: id1, p_summary: "تم", p_materials: [] })).includes("PHOTOS_REQUIRED"), "a before photo alone is not enough");
    await tech.rpc("add_ticket_photo", { p_id: id1, p_kind: "after", p_path: "ticket/test6-after.jpg" });
    ok(err(await tech.rpc("complete_ticket", { p_id: id1, p_summary: "", p_materials: [] })).includes("NOTE_REQUIRED"), "a work description is required");
    // stock for the technician
    const cable = (await service.from("items").insert({ name: "فحص6 كابل", unit_id: unit, item_class: "consumable", source: "manual" }).select("id").single()).data.id;
    const rod = (await service.from("items").insert({ name: "فحص6 مثقاب", unit_id: unit, item_class: "asset", source: "manual" }).select("id").single()).data.id;
    await keeper.rpc("receive_goods", { p_warehouse: wh, p_party: null, p_lines: [{ item_id: cable, qty: 10, condition: "new" }] });
    const whH = (await service.from("holders").select("id").eq("kind", "warehouse").eq("warehouse_id", wh).is("project_id", null).single()).data.id;
    const iss = await keeper.rpc("create_transfer", { p_type: "issue", p_from: whH, p_to_kind: "user", p_to_ref: ids.tech, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: cable, qty: 5, condition: "new" }] });
    await tech.rpc("respond_transfer", { p_id: iss.data.id, p_decision: "full" });
    const techH = (await service.from("holders").select("id").eq("kind", "user").eq("user_id", ids.tech).is("project_id", null).single()).data.id;
    const bal = async () => ((await service.from("v_stock").select("qty").eq("holder_id", techH).eq("item_id", cable)).data ?? []).reduce((n, r) => n + Number(r.qty), 0);
    ok((await bal()) === 5, "the technician holds 5 cables");
    ok(err(await tech.rpc("complete_ticket", { p_id: id1, p_summary: "تم", p_materials: [{ item_id: rod, qty: 1, condition: "new" }] })).includes("ASSET_NOT_CONSUMABLE"), "tools cannot be listed as used materials");
    const done = await tech.rpc("complete_ticket", { p_id: id1, p_summary: "غيّرت القاطع", p_materials: [{ item_id: cable, qty: 2, condition: "new" }] });
    ok(!done.error, "technician completes with materials", done.error?.message);
    ok((await bal()) === 3, "2 cables left his custody");
    ok(((await service.from("transfers").select("id").eq("type", "consume").not("ticket_id", "is", null).eq("ticket_id", id1)).data ?? []).length === 1, "the movement is tied to the ticket");
    ok(((await mgr.from("notifications").select("id").eq("kind", "ticket_done").gte("created_at", started)).data ?? []).length >= 1, "the manager is notified of completion");
    ok(((await service.from("tasks").select("id").eq("ref_id", id1).eq("status", "open")).data ?? []).length === 0, "the task is closed");
    ok(err(await tech.rpc("complete_ticket", { p_id: id1, p_summary: "تم", p_materials: [] })).includes("NOT_PENDING"), "cannot complete twice");

    // ---- tracking and ratings
    const track = (phone) => service.rpc("portal_track", { p_link: link.id, p_ticket_no: t1.data.ticket_no, p_phone: phone, p_ip: IP + "t", p_device: null });
    ok((await track("0509999999")).data === null, "tracking with the wrong phone shows nothing");
    const tr = (await track("0501234567")).data;
    ok(tr?.status === "done" && !!tr.feedback_token, "tracking with number + phone shows the status and the rating link", JSON.stringify(tr));
    ok(err(await service.rpc("portal_submit_ticket_feedback", { p_token: "nope", p_satisfied: true, p_answers: [], p_notes: null, p_ip: IP + "f", p_device: null })).includes("LINK_INVALID"), "a wrong rating token is refused");
    const pending = await service.rpc("portal_submit_ticket_feedback", { p_token: (await service.from("maintenance_tickets").select("feedback_token").eq("id", t2.data.id).single()).data.feedback_token, p_satisfied: true, p_answers: [], p_notes: null, p_ip: IP + "f", p_device: null });
    ok(err(pending).includes("NOT_PENDING"), "a ticket that is not finished cannot be rated");
    const rate = await service.rpc("portal_submit_ticket_feedback", { p_token: tr.feedback_token, p_satisfied: false, p_answers: [{ label: "جودة الإصلاح", score: 1 }], p_notes: "تأخر", p_ip: IP + "f", p_device: null });
    ok(!rate.error, "the customer rates the maintenance", rate.error?.message);
    ok(err(await service.rpc("portal_submit_ticket_feedback", { p_token: tr.feedback_token, p_satisfied: true, p_answers: [], p_notes: null, p_ip: IP + "f", p_device: null })).includes("ALREADY_RATED"), "one rating per ticket");
    const fb = await service.rpc("portal_submit_feedback", { p_link: link.id, p_name: "زبون", p_phone: "0501112233", p_project: proj, p_apt_no: "ZZ9", p_address: null, p_satisfied: false, p_answers: [], p_notes: "ملاحظة", p_ip: IP + "a", p_device: null });
    ok(!fb.error, "apartment rating accepted", fb.error?.message);
    const seen = async (c) => ((await c.from("customer_feedback").select("id").eq("link_id", link.id)).data ?? []).length;
    ok((await seen(mgr)) === 2 && (await seen(admin)) === 2, "ratings reach the admin and the permission holder");
    ok((await seen(tech)) === 0 && (await seen(driver)) === 0 && (await seen(eng)) === 0, "other employees never see customer ratings");
    ok(!!(await mgr.rpc("link_feedback_apartment", { p_id: fb.data.id, p_apartment: (uniq ?? inProj[0]).id })).error, "linking a rating needs the customers edit permission");
    ok(!(await admin.rpc("link_feedback_apartment", { p_id: fb.data.id, p_apartment: (uniq ?? inProj[0]).id })).error, "the admin links it");
    ok(!!(await driver.from("feedback_criteria").insert({ kind: "apartment", label: "x" })).error, "employees cannot edit the rating points");
    ok(!(await mgr.rpc("close_ticket", { p_id: id1 })).error, "the manager closes the finished ticket");
  } finally {
    await cleanup();
  }
}
