// Phase 4 + 5 checks: incidents (report, status, closing with stock effect), consumption rules, request colors,
// approval path, issue → confirm → return → close math (damaged and lost separate), similar-apartment outlier.
// Uses invented "فحص5" items and removes exactly what it created, so real custody data is never touched.
export async function phase4Checks({ service, as, ok, ids }) {
  console.log("Phase 4+5: incidents, waste controls, material requests");
  const admin = await as("admin");
  const keeper = await as("keeper");
  const driver = await as("driver");
  const eng = await as("engineer");
  const eng2 = await as("eng2");
  const guard = await as("guard1");
  const mgrP = await as("mgr.projects");
  const mgrW = await as("mgr.warehouse");
  const unit = (await service.from("units").select("id").eq("name", "حبة").single()).data.id;
  const wh = (await service.from("warehouses").select("id").eq("name", "المستودع الرئيسي").single()).data.id;
  const proj24 = (await service.from("projects").select("id").eq("name", "بركة 24").single()).data.id;
  const started = new Date().toISOString();
  const err = (r) => r.error?.message ?? "";
  const L = (item, n, condition = "new") => [{ item_id: item, qty: n, condition }];

  // apartments of بركة 24 and one more apartment type member in another project (for the outlier)
  const apts = (await service.from("apartments").select("id, apartment_type_id, floors!inner(buildings!inner(project_id))")).data ?? [];
  const mine = apts.find((a) => a.floors.buildings.project_id === proj24);
  const type = mine.apartment_type_id;
  const others = apts.filter((a) => a.apartment_type_id === type && a.id !== mine.id).slice(0, 3);

  async function cleanup() {
    const items = ((await service.from("items").select("id").like("name", "فحص5%")).data ?? []).map((i) => i.id);
    if (!items.length) return;
    const reqIds = [...new Set(((await service.from("material_request_lines").select("request_id").in("item_id", items)).data ?? []).map((l) => l.request_id))];
    const tr = [...new Set(((await service.from("transfer_lines").select("transfer_id").in("item_id", items)).data ?? []).map((l) => l.transfer_id))];
    const inc = ((await service.from("incidents").select("id").or(`item_id.in.(${items.join(",")}),transfer_id.in.(${[...tr, "00000000-0000-0000-0000-000000000000"].join(",")})`)).data ?? []).map((i) => i.id);
    await service.from("incidents").delete().in("id", [...inc, "00000000-0000-0000-0000-000000000000"]);
    await service.from("tasks").delete().in("ref_id", [...tr, ...reqIds, ...inc, "00000000-0000-0000-0000-000000000000"]);
    if (tr.length) {
      await service.from("transfer_lines").delete().in("transfer_id", tr);
      await service.from("transfers").delete().in("parent_id", tr);
      await service.from("transfers").delete().in("id", tr);
    }
    if (reqIds.length) await service.from("material_requests").delete().in("id", reqIds);
    await service.from("consumption_rules").delete().in("item_id", items);
    await service.from("items").delete().in("id", items);
    await service.from("notifications").delete().gte("created_at", started);
  }
  await cleanup();
  const mk = async (name, cls) => (await service.from("items").insert({ name, unit_id: unit, item_class: cls, source: "manual" }).select("id").single()).data.id;
  const itemC = await mk("فحص5 زوايا", "consumable");
  const itemA = await mk("فحص5 مثقاب", "asset");
  const holder = async (kind, col, ref, project = null) => {
    let q = service.from("holders").select("id").eq("kind", kind);
    if (col) q = q.eq(col, ref);
    q = project ? q.eq("project_id", project) : q.is("project_id", null);
    return (await q.maybeSingle()).data?.id ?? null;
  };
  const stock = async (h, item) => (!h ? 0 : ((await service.from("v_stock").select("qty").eq("holder_id", h).eq("item_id", item)).data ?? []).reduce((n, r) => n + Number(r.qty), 0));

  // closing/write-off run without the optional approval steps; the admin's real setting is restored after
  const approvalsBefore = (await service.from("settings").select("value").eq("key", "approvals").single()).data.value;
  await service.from("settings").update({ value: { ...approvalsBefore, ops: { ...approvalsBefore.ops, incident: { ...approvalsBefore.ops.incident, required: false }, correction: { ...approvalsBefore.ops.correction, required: false }, material_request: { ...approvalsBefore.ops.material_request, required: true } } } }).eq("key", "approvals");
  try {
    // ---------------- Phase 4: incidents ----------------
    const noPhoto = await keeper.rpc("create_incident", { p_kind: "lost", p_item: itemA, p_qty: 1, p_shape: null, p_size: null, p_occurred: null, p_reason: "ضاع", p_comment: null, p_photo: null });
    ok(err(noPhoto).includes("PHOTO_REQUIRED"), "a report needs a photo (default setting)", err(noPhoto));
    const bad = await keeper.rpc("create_incident", { p_kind: "shortage", p_item: itemA, p_qty: 1, p_shape: null, p_size: null, p_occurred: null, p_reason: "x", p_comment: null, p_photo: "incident-photos/x.jpg" });
    ok(!!bad.error, "reports are only damaged or lost (shortages come from receipts)");
    const inc = await keeper.rpc("create_incident", { p_kind: "lost", p_item: itemA, p_qty: 1, p_shape: "حديد", p_size: "13مم", p_occurred: null, p_reason: "ضاع في الموقع", p_comment: "ملاحظة", p_photo: "incident-photos/x.jpg" });
    ok(!inc.error && inc.data?.doc_no?.startsWith("INC-"), "keeper files a lost-tool report", inc.error?.message);
    const incId = inc.data?.id;
    ok(((await mgrW.from("incidents").select("id").eq("id", incId)).data ?? []).length === 1, "his manager sees it");
    ok(((await admin.from("incidents").select("id").eq("id", incId)).data ?? []).length === 1, "the admin sees it");
    ok(((await driver.from("incidents").select("id").eq("id", incId)).data ?? []).length === 0, "an unrelated employee does not");
    ok(((await mgrW.from("tasks").select("id").eq("ref_id", incId).eq("type", "incident")).data ?? []).length === 1, "the manager gets an incident task");
    ok(!!(await keeper.rpc("set_incident_status", { p_id: incId, p_status: "investigating" })).error, "the reporter cannot move his own report along");
    ok(!(await mgrW.rpc("set_incident_status", { p_id: incId, p_status: "investigating" })).error, "the manager starts the investigation");
    const noNote = await mgrW.rpc("close_incident", { p_id: incId, p_resolution: "no_action", p_holder: null, p_condition: null, p_note: "" });
    ok(err(noNote).includes("NOTE_REQUIRED"), "closing needs a note");
    ok(!!(await driver.rpc("close_incident", { p_id: incId, p_resolution: "no_action", p_holder: null, p_condition: null, p_note: "x" })).error, "a stranger cannot close it");
    const noHolder = await mgrW.rpc("close_incident", { p_id: incId, p_resolution: "written_off", p_holder: null, p_condition: null, p_note: "شطب" });
    ok(err(noHolder).includes("HOLDER_REQUIRED"), "write-off needs the holder to deduct from", err(noHolder));
    // give the keeper's warehouse stock of the asset, then write it off
    await keeper.rpc("receive_goods", { p_warehouse: wh, p_party: null, p_lines: L(itemA, 3, "used") });
    const whHolder = await holder("warehouse", "warehouse_id", wh);
    const wo = await mgrW.rpc("close_incident", { p_id: incId, p_resolution: "written_off", p_holder: whHolder, p_condition: "used", p_note: "شطب بعد التحقق" });
    ok(!wo.error && (await stock(whHolder, itemA)) === 2, "write-off deducts the item with a correction movement", wo.error?.message);
    ok(((await mgrW.from("tasks").select("id").eq("ref_id", incId).eq("status", "open")).data ?? []).length === 0, "closing closes the tasks");
    ok(err(await mgrW.rpc("close_incident", { p_id: incId, p_resolution: "no_action", p_holder: null, p_condition: null, p_note: "x" })).includes("NOT_PENDING"), "a closed report cannot be closed again");

    // shortages from a partial receipt become incidents and resolve against the loss holder
    await keeper.rpc("receive_goods", { p_warehouse: wh, p_party: null, p_lines: L(itemC, 40) });
    const send = async (n) => (await keeper.rpc("create_transfer", { p_type: "issue", p_from: whHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemC, n) })).data.id;
    const partial = async (t, got) => {
      const line = (await service.from("transfer_lines").select("id").eq("transfer_id", t).single()).data.id;
      return driver.rpc("respond_transfer", { p_id: t, p_decision: "partial", p_lines: [{ line_id: line, qty_received: got }], p_note: "ناقص" });
    };
    const t1 = await send(10);
    await partial(t1, 6);
    const sh1 = (await service.from("incidents").select("id, kind, qty, status").eq("transfer_id", t1)).data ?? [];
    ok(sh1.length === 1 && sh1[0].kind === "shortage" && Number(sh1[0].qty) === 4, "a partial receipt opens a shortage incident for the missing 4");
    // V3 no longer parks anything in a "loss" holder (it may not exist at all after a reset): its balance is then 0
    const loss = (await service.from("holders").select("id").eq("kind", "loss").maybeSingle()).data?.id ?? "00000000-0000-0000-0000-000000000000";
    ok(err(await mgrW.rpc("close_incident", { p_id: sh1[0].id, p_resolution: "no_action", p_holder: null, p_condition: null, p_note: "x" })).includes("USE_CLOSE_SHORTAGE"), "a V3 shortage is closed only through close_shortage (admin)");
    const whAt1 = await stock(whHolder, itemC);
    ok(!!(await mgrW.rpc("close_shortage", { p_id: sh1[0].id, p_resolution: "loss", p_user: null, p_note: "x" })).error, "only the admin closes a shortage");
    ok(!(await admin.rpc("close_shortage", { p_id: sh1[0].id, p_resolution: "loss", p_user: null, p_note: "ضاع فعلاً" })).error && (await stock(whHolder, itemC)) === whAt1 - 4 && (await stock(loss, itemC)) === 0, "loss: the missing 4 leave the sender's custody");
    const t2 = await send(10);
    await partial(t2, 5);
    const sh2 = (await service.from("incidents").select("id").eq("transfer_id", t2)).data[0].id;
    const whBefore = await stock(whHolder, itemC);
    const drvBefore = await stock(await holder("user", "user_id", ids.driver), itemC);
    ok(!(await admin.rpc("close_shortage", { p_id: sh2, p_resolution: "found", p_user: null, p_note: "وُجدت" })).error && (await stock(whHolder, itemC)) === whBefore - 5 && (await stock(await holder("user", "user_id", ids.driver), itemC)) === drvBefore + 5, "found (انوجدت): the missing 5 are delivered to the receiver");
    const rej = await send(2);
    await driver.rpc("respond_transfer", { p_id: rej, p_decision: "reject", p_note: "تالفة" });
    const ri = (await service.from("incidents").select("id, kind").eq("transfer_id", rej)).data ?? [];
    ok(ri.length === 1 && ri[0].kind === "rejected", "a rejection opens an incident too");

    // ---------------- Phase 5: rules ----------------
    const rule = { item_id: itemC, scope: "apartment", apartment_type_id: type, expected_qty: 100, green_pct: 100, yellow_pct: 125 };
    ok(!!(await eng.from("consumption_rules").insert(rule)).error, "an employee cannot write rules");
    ok(!!(await admin.from("consumption_rules").insert({ ...rule, item_id: itemA })).error, "rules refuse assets and tools (consumables only)");
    ok(!(await admin.from("consumption_rules").insert(rule)).error, "the admin adds a rule");
    ok(!!(await admin.from("consumption_rules").insert(rule)).error, "one rule per item and type");
    const prev = async (c, n) => c.rpc("preview_request", { p_scope: "apartment", p_apartment: mine.id, p_floor: null, p_lines: L(itemC, n) });
    ok((await prev(eng, 50)).data?.color === "green", "50 of 100 → green");
    ok((await prev(eng, 110)).data?.color === "yellow", "110 of 100 → yellow");
    ok((await prev(eng, 150)).data?.color === "red", "150 of 100 → red");
    ok(err(await eng.rpc("preview_request", { p_scope: "apartment", p_apartment: mine.id, p_floor: null, p_lines: L(itemA, 1) })).includes("NOT_CONSUMABLE"), "an asset cannot be requested");
    ok(!!(await guard.rpc("preview_request", { p_scope: "apartment", p_apartment: mine.id, p_floor: null, p_lines: L(itemC, 5) })).error, "a guard cannot request");
    ok(!!(await prev(eng2, 5)).error, "staff of another project cannot request for this apartment");

    // ---------------- requests: green auto, yellow approval, red reject ----------------
    const mkReq = (n) => eng.rpc("create_request", { p_scope: "apartment", p_apartment: mine.id, p_floor: null, p_lines: L(itemC, n), p_note: null });
    const r1 = await mkReq(50);
    ok(r1.data?.status === "approved" && r1.data?.color === "green", "green passes without approval", r1.error?.message);
    const r2 = await mkReq(60);
    ok(r2.data?.status === "pending_approval" && r2.data?.color === "yellow", "yellow (cumulative 110%) needs approval", r2.error?.message);
    ok(((await mgrP.from("tasks").select("id").eq("ref_id", r2.data.id).eq("type", "approval")).data ?? []).length === 1, "the approver gets an approval task");
    ok(!!(await eng.rpc("decide_request", { p_id: r2.data.id, p_approve: true })).error, "the requester cannot approve his own request");
    ok(!(await mgrP.rpc("decide_request", { p_id: r2.data.id, p_approve: true })).error, "the approver approves");
    ok(err(await mgrP.rpc("decide_request", { p_id: r2.data.id, p_approve: true })).includes("NOT_PENDING"), "double approval is refused");
    const r3 = await mkReq(60);
    ok(r3.data?.color === "red" && r3.data?.status === "pending_approval", "cumulative 170% is red", r3.error?.message);
    ok(((await admin.from("notifications").select("id").eq("kind", "request_red")).data ?? []).length >= 1, "red alerts the admin urgently");
    ok(err(await mgrP.rpc("decide_request", { p_id: r3.data.id, p_approve: false })).includes("NOTE_REQUIRED"), "a rejection needs a note");
    ok(!(await mgrP.rpc("decide_request", { p_id: r3.data.id, p_approve: false, p_note: "زيادة" })).error, "rejected");
    ok((await prev(eng, 10)).data?.color === "yellow", "a rejected request no longer counts toward the total");
    ok(((await eng2.from("material_requests").select("id").eq("id", r1.data.id)).data ?? []).length === 0, "another project's staff cannot read it");
    ok(((await guard.from("material_requests").select("id")).data ?? []).length === 0, "nor can a guard");

    // ---------------- issue → confirm → partial → return → close ----------------
    await keeper.rpc("receive_goods", { p_warehouse: wh, p_party: null, p_lines: L(itemC, 200) });
    ok(!!(await eng.rpc("issue_request", { p_id: r1.data.id, p_from: whHolder })).error, "only the keeper issues a request");
    const i1 = await keeper.rpc("issue_request", { p_id: r1.data.id, p_from: whHolder });
    ok(!i1.error, "the keeper issues the approved request", i1.error?.message);
    ok(err(await keeper.rpc("close_request", { p_id: r1.data.id })).length > 0, "cannot close while the issue is unconfirmed");
    ok(!(await eng.rpc("respond_transfer", { p_id: i1.data.id, p_decision: "full" })).error, "the engineer confirms the issue");
    ok((await service.from("material_requests").select("status").eq("id", r1.data.id).single()).data.status === "in_use", "the request is now in use");
    const aptHolder = await holder("apartment", "apartment_id", mine.id, proj24);
    // surplus back: 5 good (real flow), 3 damaged (inserted directly: the check-list result)
    const back = await eng.rpc("create_transfer", { p_type: "return", p_from: aptHolder, p_to_kind: "warehouse", p_to_ref: wh, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemC, 5), p_notes: null, p_request: r1.data.id });
    ok(!back.error, "the engineer returns 5 surplus linked to the request", back.error?.message);
    await keeper.rpc("respond_transfer", { p_id: back.data.id, p_decision: "full" });
    const dmg = (await service.from("transfers").insert({ doc_no: "TEST-5-D1", type: "return", from_holder: aptHolder, to_holder: whHolder, status: "confirmed", material_request_id: r1.data.id, confirmed_at: new Date().toISOString() }).select("id").single()).data.id;
    await service.from("transfer_lines").insert({ transfer_id: dmg, item_id: itemC, unit_id: unit, qty: 3, qty_received: 3, condition: "damaged" });
    const live = (await eng.rpc("request_numbers", { p_id: r1.data.id })).data?.[0];
    ok(live && Number(live.received) === 50 && Number(live.returned_ok) === 5 && Number(live.returned_damaged) === 3 && Number(live.consumed) === 45, "live numbers: received 50, returned 5, damaged 3, consumed 45", JSON.stringify(live));
    ok(!!(await guard.rpc("close_request", { p_id: r1.data.id })).error, "a stranger cannot close it");
    const c1 = await eng.rpc("close_request", { p_id: r1.data.id });
    const l1 = (await service.from("material_request_lines").select("*").eq("request_id", r1.data.id).single()).data;
    ok(!c1.error && Number(l1.consumed) === 45 && Number(l1.returned_damaged) === 3 && Number(l1.lost) === 0 && l1.final_color === "green", "closed: consumed = received − good returns; damaged shown separately", c1.error?.message);
    ok(l1.outlier === false, "no outlier without similar apartments");

    // second request: partial receipt → lost shown separately; similar apartments make it an outlier
    const i2 = await keeper.rpc("issue_request", { p_id: r2.data.id, p_from: whHolder });
    const line2 = (await service.from("transfer_lines").select("id").eq("transfer_id", i2.data.id).single()).data.id;
    await eng.rpc("respond_transfer", { p_id: i2.data.id, p_decision: "partial", p_lines: [{ line_id: line2, qty_received: 50 }], p_note: "ناقصة" });
    const shReq = (await service.from("incidents").select("id").eq("transfer_id", i2.data.id).eq("kind", "shortage")).data?.[0];
    if (shReq) await admin.rpc("close_shortage", { p_id: shReq.id, p_resolution: "loss", p_user: null, p_note: "فقدان" });
    for (const [idx, o] of others.entries()) {
      const rq = (await service.from("material_requests").insert({ doc_no: `TEST-5-R${idx}`, scope: "apartment", apartment_id: o.id, project_id: o.floors.buildings.project_id, status: "closed", color: "green" }).select("id").single()).data.id;
      await service.from("material_request_lines").insert({ request_id: rq, item_id: itemC, unit_id: unit, qty: 10, consumed: 10 + idx });
    }
    await service.from("consumption_rules").update({ expected_qty: 80 }).eq("item_id", itemC);
    const c2 = await eng.rpc("close_request", { p_id: r2.data.id });
    const l2 = (await service.from("material_request_lines").select("*").eq("request_id", r2.data.id).single()).data;
    ok(!c2.error && Number(l2.consumed) === 50 && Number(l2.lost) === 10, "second request: consumed 50, lost 10 (separate numbers)", c2.error?.message);
    ok(l2.final_color === "yellow" && Number(l2.final_pct) === 118.8, "final color uses the total consumed vs expected (95 of 80 → yellow)", `${l2.final_color} ${l2.final_pct}`);
    ok(others.length < 3 || l2.outlier === true, "flagged: far above similar apartments (mean + 2σ)");
    ok(((await admin.from("notifications").select("id").eq("kind", "request_report")).data ?? []).length >= 1, "the report reaches the admin");
    ok((await service.from("material_requests").select("status").eq("id", r2.data.id).single()).data.status === "closed", "the request is closed");
    ok(((await admin.rpc("copy_rules", { p_from: type, p_to: type })).error?.message ?? "").includes("SAME_HOLDER"), "copy_rules refuses the same type");
    ok(!!(await eng.rpc("copy_rules", { p_from: type, p_to: others[0]?.apartment_type_id ?? type })).error, "only the admin copies rules");
  } finally {
    await service.from("settings").update({ value: approvalsBefore }).eq("key", "approvals");
    await cleanup();
  }
}
