// Phase 7 checks: forms (draft/approved lock), sending to an audience with exclusions, evaluator fallback, the four stages
// in order (stage 1 is never erased), weighted scores and colours, who can see what, closed cycles.
// Uses invented "فحص7" names and removes exactly what it created.
import { createClient } from "@supabase/supabase-js";

export async function phase7Checks({ service, as, ok, ids }) {
  console.log("Phase 7: mutual evaluation");
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const admin = await as("admin");
  const mMaint = await as("mgr.maint");
  const mWare = await as("mgr.warehouse");
  const tech = await as("tech");
  const driver = await as("driver");
  const keeper = await as("keeper");
  const started = new Date().toISOString();
  const err = (r) => r.error?.message ?? "";
  const z = "00000000-0000-0000-0000-000000000000";
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

  async function cleanup() {
    const cy = ((await service.from("evaluation_cycles").select("id").like("name", "فحص7%")).data ?? []).map((c) => c.id);
    const evs = ((await service.from("evaluations").select("id").in("cycle_id", [...cy, z])).data ?? []).map((e) => e.id);
    await service.from("tasks").delete().in("ref_id", [...evs, z]);
    await service.from("evaluation_cycles").delete().in("id", [...cy, z]);
    await service.from("evaluation_templates").delete().like("name", "فحص7%");
    await service.from("notifications").delete().gte("created_at", started);
  }
  await cleanup();
  try {
    for (const t of ["evaluation_templates", "evaluation_criteria", "evaluation_cycles", "evaluations", "evaluation_stages"]) {
      const r = await anon.from(t).select("id").limit(1);
      ok(!!r.error || (r.data ?? []).length === 0, `anonymous cannot read ${t}`);
    }

    // ---- forms
    ok(!!(await tech.from("evaluation_templates").insert({ name: "فحص7 ممنوع" })).error, "an employee cannot create a form");
    const t1 = (await admin.from("evaluation_templates").insert({ name: "فحص7 فورم", scale: "0-10" }).select("id").single()).data;
    ok(err(await admin.from("evaluation_templates").update({ status: "approved" }).eq("id", t1.id)).includes("NO_CRITERIA"), "a form with no items cannot be approved");
    const crit = (await admin.from("evaluation_criteria").insert([
      { template_id: t1.id, label: "الالتزام", weight: 1, stage: "both", sort: 0 },
      { template_id: t1.id, label: "الجودة", weight: 3, stage: "1", sort: 1 },
      { template_id: t1.id, label: "التطوير", weight: 2, stage: "2", sort: 2 },
    ]).select("id, label")).data;
    const A = crit.find((c) => c.label === "الالتزام").id, B = crit.find((c) => c.label === "الجودة").id, C = crit.find((c) => c.label === "التطوير").id;
    ok(((await tech.from("evaluation_templates").select("id").eq("id", t1.id)).data ?? []).length === 0, "an employee cannot read a draft form");
    ok(err(await admin.rpc("send_cycle", { p_template: t1.id, p_name: "فحص7 مسودة", p_starts: day(0), p_ends: day(30), p_mode: "custom", p_include: [ids.tech], p_exclude: [] })).includes("TEMPLATE_NOT_APPROVED"), "a draft form cannot be sent");
    ok(!(await admin.from("evaluation_templates").update({ status: "approved" }).eq("id", t1.id)).error, "the admin approves the form");
    ok(err(await admin.from("evaluation_criteria").update({ weight: 9 }).eq("id", A)).includes("TEMPLATE_LOCKED"), "an approved form's items cannot change");
    ok(err(await admin.from("evaluation_templates").update({ name: "فحص7 غيّر" }).eq("id", t1.id)).includes("TEMPLATE_LOCKED"), "an approved form cannot be edited");
    ok(err(await admin.from("evaluation_templates").delete().eq("id", t1.id)).includes("TEMPLATE_LOCKED"), "an approved form cannot be deleted");
    const copy = await admin.rpc("copy_template", { p_id: t1.id });
    ok(!copy.error && ((await admin.from("evaluation_criteria").select("id").eq("template_id", copy.data)).data ?? []).length === 3, "copy as draft keeps the items");
    ok(err(await tech.rpc("send_cycle", { p_template: t1.id, p_name: "فحص7 x", p_starts: day(0), p_ends: day(9), p_mode: "everyone", p_include: [], p_exclude: [] })).includes("NOT_ALLOWED"), "only the admin can send");

    // ---- sending: audience, exclusion, evaluator
    const send1 = await admin.rpc("send_cycle", { p_template: t1.id, p_name: "فحص7 دورة", p_starts: day(0), p_ends: day(30), p_mode: "custom", p_include: [ids.tech, ids.driver, ids.keeper], p_exclude: [ids.keeper] });
    ok(!send1.error && send1.data.count === 2, "custom audience minus the excluded person = 2", send1.error?.message);
    const cyc1 = send1.data.cycle_id;
    const ev = async (uid) => (await service.from("evaluations").select("*").eq("cycle_id", cyc1).eq("employee_id", uid).maybeSingle()).data;
    const eTech = await ev(ids.tech), eDriver = await ev(ids.driver);
    ok(!!eTech && !!eDriver && !(await ev(ids.keeper)), "the excluded person gets nothing");
    ok(eTech.evaluator_id === ids["mgr.maint"] && eDriver.evaluator_id === ids["mgr.warehouse"], "the evaluator is the direct manager");
    ok(((await service.from("tasks").select("id").eq("ref_id", eTech.id).eq("type", "evaluation").eq("assignee_id", ids.tech).eq("status", "open")).data ?? []).length === 1, "the employee gets an evaluation task");
    const allIds = Object.values(ids);
    const send2 = await admin.rpc("send_cycle", { p_template: t1.id, p_name: "فحص7 مدراء", p_starts: day(0), p_ends: day(9), p_mode: "all_managers", p_include: [], p_exclude: allIds.filter((i) => i !== ids["mgr.design"]) });
    const e2 = (await service.from("evaluations").select("employee_id, evaluator_id").eq("cycle_id", send2.data?.cycle_id)).data ?? [];
    ok(e2.length === 1 && e2[0].employee_id === ids["mgr.design"], "all managers (minus exclusions) reaches only managers");
    const send3 = await admin.rpc("send_cycle", { p_template: t1.id, p_name: "فحص7 موظفون", p_starts: day(0), p_ends: day(9), p_mode: "all_employees", p_include: [], p_exclude: allIds.filter((i) => i !== ids.driver2) });
    ok(send3.data?.count === 1, "all employees (minus exclusions) reaches an employee");
    const send4 = await admin.rpc("send_cycle", { p_template: t1.id, p_name: "فحص7 أدمن", p_starts: day(0), p_ends: day(9), p_mode: "custom", p_include: [ids.admin2], p_exclude: [] });
    const e4 = (await service.from("evaluations").select("evaluator_id").eq("cycle_id", send4.data?.cycle_id)).data ?? [];
    ok(e4[0]?.evaluator_id === ids.admin, "a person with no manager is evaluated by the admin who sent it");
    ok(err(await admin.rpc("send_cycle", { p_template: t1.id, p_name: "فحص7 فارغ", p_starts: day(0), p_ends: day(9), p_mode: "all_managers", p_include: [], p_exclude: allIds })).includes("NO_AUDIENCE"), "an empty audience is refused");
    ok(err(await admin.rpc("send_cycle", { p_template: t1.id, p_name: "فحص7 تواريخ", p_starts: day(9), p_ends: day(1), p_mode: "everyone", p_include: [], p_exclude: [] })).includes("FIELDS_REQUIRED"), "end before start is refused");

    // ---- visibility
    const seen = async (c, id) => ((await c.from("evaluations").select("id").eq("id", id)).data ?? []).length;
    ok((await seen(tech, eTech.id)) === 1 && (await seen(driver, eTech.id)) === 0, "an employee sees only his own evaluation");
    ok((await seen(mMaint, eTech.id)) === 1 && (await seen(mWare, eTech.id)) === 0 && (await seen(mWare, eDriver.id)) === 1, "a manager sees only his team's");
    ok((await seen(admin, eTech.id)) === 1, "the admin sees all");
    const cycSeen = async (c) => ((await c.from("evaluation_cycles").select("id").eq("id", cyc1)).data ?? []).length;
    ok((await cycSeen(tech)) === 1 && (await cycSeen(keeper)) === 0 && (await cycSeen(mMaint)) === 1, "a participant reads his cycle, an outsider does not");

    // ---- stages
    const say = (c, id, scores) => c.rpc("submit_stage", { p_eval: id, p_scores: scores, p_comment: null });
    ok(err(await say(driver, eTech.id, { [A]: 5, [B]: 5 })).includes("NOT_ALLOWED"), "someone else cannot submit my self-evaluation");
    ok(err(await say(tech, eTech.id, { [A]: 5 })).includes("SCORES_REQUIRED"), "every item of the round is required");
    ok(err(await say(tech, eTech.id, { [A]: 11, [B]: 5 })).includes("SCORE_OUT_OF_RANGE"), "a score above the scale is refused");
    const s1 = await say(tech, eTech.id, { [A]: 8, [B]: 6, [C]: 1 });
    ok(!s1.error && s1.data.score === 6.5 && s1.data.status === "manager_1", "self 1 → weighted score 6.5 (items of the other round ignored), now with the manager", s1.error?.message);
    ok(err(await say(tech, eTech.id, { [A]: 9, [B]: 9 })).includes("NOT_ALLOWED"), "the employee cannot submit the manager's stage");
    ok(err(await say(mWare, eTech.id, { [A]: 9, [B]: 9 })).includes("NOT_ALLOWED"), "another manager cannot either");
    ok(((await service.from("tasks").select("id").eq("ref_id", eTech.id).eq("assignee_id", ids["mgr.maint"]).eq("status", "open")).data ?? []).length === 1, "the manager gets a task");
    const m1 = await say(mMaint, eTech.id, { [A]: 9, [B]: 9 });
    ok(!m1.error && m1.data.status === "self_2", "manager 1 → back to the employee", m1.error?.message);
    ok(err(await say(tech, eTech.id, { [A]: 7, [B]: 7 })).includes("SCORES_REQUIRED"), "round 2 asks for round 2's items (التطوير)");
    const s2 = await say(tech, eTech.id, { [A]: 7, [C]: 9 });
    ok(!s2.error && Math.abs(s2.data.score - 8.33) < 0.01 && s2.data.status === "manager_2", "self 2 is a new independent round (8.33)", s2.error?.message);
    const m2 = await say(admin, eTech.id, { [A]: 10, [C]: 10 });
    ok(!m2.error && m2.data.status === "done", "the admin may give the final manager rating", m2.error?.message);
    const fin = (await service.from("evaluations").select("status, final_score, final_color").eq("id", eTech.id).single()).data;
    ok(fin.status === "done" && Number(fin.final_score) === 10 && fin.final_color === "green", "final = last manager stage, green");
    const st = (await service.from("evaluation_stages").select("stage, computed_score").eq("evaluation_id", eTech.id)).data ?? [];
    ok(st.length === 4 && Number(st.find((x) => x.stage === "self_1").computed_score) === 6.5, "all four stages are kept, stage 1 untouched");
    ok(err(await service.from("evaluation_stages").update({ computed_score: 1 }).eq("evaluation_id", eTech.id)).includes("STAGE_LOCKED"), "a submitted stage cannot be changed");
    ok(err(await service.from("evaluation_stages").delete().eq("evaluation_id", eTech.id)).includes("STAGE_LOCKED"), "…or deleted on its own");
    ok(err(await say(tech, eTech.id, { [A]: 1, [C]: 1 })).includes("NOT_PENDING"), "nothing more after done");
    ok(((await tech.from("evaluation_stages").select("id").eq("evaluation_id", eTech.id)).data ?? []).length === 4 && ((await driver.from("evaluation_stages").select("id").eq("evaluation_id", eTech.id)).data ?? []).length === 0, "stages are visible to the person, hidden from others");

    // ---- colours + a form without round 2 + closing
    const t2 = (await admin.from("evaluation_templates").insert({ name: "فحص7 نجوم", scale: "stars5", color_thresholds: { green_min: 80, yellow_min: 60 } }).select("id").single()).data;
    const X = (await admin.from("evaluation_criteria").insert({ template_id: t2.id, label: "س", weight: 1, stage: "1", sort: 0 }).select("id").single()).data.id;
    await admin.from("evaluation_templates").update({ status: "approved" }).eq("id", t2.id);
    const c2 = (await admin.rpc("send_cycle", { p_template: t2.id, p_name: "فحص7 نجوم دورة", p_starts: day(0), p_ends: day(9), p_mode: "custom", p_include: [ids.driver, ids.keeper], p_exclude: [] })).data;
    const eD = (await service.from("evaluations").select("id").eq("cycle_id", c2.cycle_id).eq("employee_id", ids.driver).single()).data;
    await say(driver, eD.id, { [X]: 5 });
    const mm = await say(mWare, eD.id, { [X]: 3 });
    const fd = (await service.from("evaluations").select("status, final_score, final_color").eq("id", eD.id).single()).data;
    ok(!mm.error && fd.status === "done" && fd.final_color === "yellow", "no round-2 items → ends after manager 1; 3 of 5 stars = yellow", mm.error?.message);
    const eK = (await service.from("evaluations").select("id").eq("cycle_id", c2.cycle_id).eq("employee_id", ids.keeper).single()).data;
    await say(keeper, eK.id, { [X]: 5 });
    await say(mWare, eK.id, { [X]: 1 });
    ok((await service.from("evaluations").select("final_color").eq("id", eK.id).single()).data.final_color === "red", "1 of 5 stars = red");
    const c3 = (await admin.rpc("send_cycle", { p_template: t2.id, p_name: "فحص7 تُغلق", p_starts: day(0), p_ends: day(9), p_mode: "custom", p_include: [ids.driver2], p_exclude: [] })).data;
    ok(err(await mWare.rpc("close_cycle", { p_id: c3.cycle_id })).includes("NOT_ALLOWED"), "only the admin closes a cycle");
    ok(!(await admin.rpc("close_cycle", { p_id: c3.cycle_id })).error, "the admin closes a cycle");
    const e3 = (await service.from("evaluations").select("id").eq("cycle_id", c3.cycle_id).single()).data;
    ok(err(await say(await as("driver2"), e3.id, { [X]: 4 })).includes("CYCLE_CLOSED"), "a closed cycle refuses submissions");
    ok(((await service.from("tasks").select("id").eq("ref_id", e3.id).eq("status", "open")).data ?? []).length === 0, "closing cancels the open tasks");
    ok(err(await tech.rpc("copy_template", { p_id: t1.id })).includes("NOT_ALLOWED"), "an employee cannot copy a form");
  } finally {
    await cleanup();
  }
}
