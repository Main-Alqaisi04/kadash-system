// Phase 3 checks: warehouse receive, issue, partial/reject, handover chain, consume, finish, corrections.
// Uses its own invented items ("فحص3 …") and removes exactly what it created. Real custody data is never touched.

export async function phase3Checks({ service, as, ok, ids }) {
  console.log("Phase 3: warehouse, handovers, shortages");
  const admin = await as("admin");
  const keeper = await as("keeper");
  const driver = await as("driver");
  const eng = await as("engineer");
  const guard = await as("guard1");
  const mgr = await as("mgr.warehouse");
  const proj = Object.fromEntries(((await service.from("projects").select("id, name")).data ?? []).map((p) => [p.name, p.id]));
  const wh = (await service.from("warehouses").select("id").eq("name", "المستودع الرئيسي").single()).data.id;
  const supplier = (await service.from("external_parties").select("id").eq("kind", "supplier").limit(1).single()).data.id;
  const unit = (await service.from("units").select("id").eq("name", "حبة").single()).data.id;
  const started = new Date().toISOString();

  async function cleanup() {
    const items = ((await service.from("items").select("id").like("name", "فحص3%")).data ?? []).map((i) => i.id);
    if (items.length) {
      const trIds = [...new Set(((await service.from("transfer_lines").select("transfer_id").in("item_id", items)).data ?? []).map((l) => l.transfer_id))];
      if (trIds.length) {
        await service.from("incidents").delete().in("transfer_id", trIds);
        await service.from("tasks").delete().in("ref_id", trIds);
        await service.from("tasks").delete().gte("created_at", started).eq("type", "return");
        await service.from("transfer_lines").delete().in("transfer_id", trIds);
        // children (shortage corrections) first, then parents
        await service.from("transfers").delete().in("parent_id", trIds);
        await service.from("transfers").delete().in("id", trIds);
      }
      await service.from("items").delete().in("id", items);
    }
    await service.from("notifications").delete().gte("created_at", started);
  }
  await cleanup();

  const mk = async (name, cls) =>
    (await service.from("items").insert({ name, unit_id: unit, item_class: cls, source: "manual" }).select("id").single()).data.id;
  const itemA = await mk("فحص3 إسمنت", "consumable");
  const itemT = await mk("فحص3 مثقاب", "asset");

  async function holderId(kind, ref, project = null) {
    let q = service.from("holders").select("id").eq("kind", kind);
    q = kind === "user" ? q.eq("user_id", ref) : kind === "warehouse" ? q.eq("warehouse_id", ref) : q;
    q = project ? q.eq("project_id", project) : q.is("project_id", null);
    return (await q.maybeSingle()).data?.id ?? null;
  }
  async function qty(holder, item) {
    if (!holder) return 0;
    const rows = (await service.from("v_stock").select("qty").eq("holder_id", holder).eq("item_id", item)).data ?? [];
    return rows.reduce((n, r) => n + Number(r.qty), 0);
  }
  const L = (item, n, condition = "new") => [{ item_id: item, qty: n, condition }];
  const err = (r) => r.error?.message ?? "";

  // the tests expect the over-balance block ON (V2 makes it an admin setting, default off)
  const custodyBefore = (await service.from("settings").select("value").eq("key", "custody").single()).data.value;
  await service.from("settings").update({ value: { ...custodyBefore, block_over_balance: true } }).eq("key", "custody");
  try {
    // --- receive into the warehouse
    ok(!!(await guard.rpc("receive_goods", { p_warehouse: wh, p_party: supplier, p_lines: L(itemA, 5) })).error, "guard cannot receive goods into the warehouse");
    const rc = await keeper.rpc("receive_goods", { p_warehouse: wh, p_party: supplier, p_lines: L(itemA, 10) });
    ok(!rc.error && rc.data?.doc_no?.startsWith("RC-"), "keeper receives goods (confirmed at once)", rc.error?.message);
    ok(!(await keeper.rpc("receive_goods", { p_warehouse: wh, p_party: supplier, p_lines: L(itemT, 2) })).error, "keeper receives an asset");
    const whHolder = await holderId("warehouse", wh);
    ok((await qty(whHolder, itemA)) === 10, "warehouse balance comes from the confirmed receipt = 10");

    // --- issue to the driver
    ok(!!(await guard.rpc("create_transfer", { p_type: "issue", p_from: whHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 1) })).error,
       "guard cannot issue from the warehouse");
    const issue = await keeper.rpc("create_transfer", { p_type: "issue", p_from: whHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 6) });
    ok(!issue.error, "keeper issues 6 to the driver (pending)", issue.error?.message);
    const t1 = issue.data.id;
    ok((await qty(whHolder, itemA)) === 10, "pending issue does not move the balance yet");
    const over = await keeper.rpc("create_transfer", { p_type: "issue", p_from: whHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 5) });
    ok(err(over).includes("INSUFFICIENT_STOCK"), "no double issue: 6 pending + 5 > 10 is refused", err(over));
    ok(((await guard.from("transfers").select("id").eq("id", t1)).data ?? []).length === 0, "a stranger cannot see a pending transfer");
    ok(((await driver.from("transfers").select("id").eq("id", t1)).data ?? []).length === 1, "the receiver sees it");
    ok(!!(await guard.rpc("respond_transfer", { p_id: t1, p_decision: "full" })).error, "a stranger cannot confirm it");
    const dTasks = (await driver.from("tasks").select("type, status").eq("ref_id", t1)).data ?? [];
    ok(dTasks.some((t) => t.type === "receive" && t.status === "open"), "the driver has an open receive task");
    ok(((await keeper.from("tasks").select("type").eq("ref_id", t1).eq("type", "deliver")).data ?? []).length === 1, "the keeper's task waits for the driver");

    // --- partial receipt: 4 of 6, shortage goes to the investigation holder
    const lineId = (await service.from("transfer_lines").select("id").eq("transfer_id", t1).single()).data.id;
    const noNote = await driver.rpc("respond_transfer", { p_id: t1, p_decision: "partial", p_lines: [{ line_id: lineId, qty_received: 4 }] });
    ok(err(noNote).includes("NOTE_REQUIRED"), "a partial receipt needs a note", err(noNote));
    const part = await driver.rpc("respond_transfer", { p_id: t1, p_decision: "partial", p_lines: [{ line_id: lineId, qty_received: 4 }], p_note: "ناقصة" });
    ok(part.data?.status === "partial", "driver confirms partially", part.error?.message);
    const driverHolder = await holderId("user", ids.driver);
    const loss = await holderId("loss", null);
    ok((await qty(whHolder, itemA)) === 4 && (await qty(driverHolder, itemA)) === 4 && (await qty(loss, itemA)) === 2,
       "balances: warehouse 4, driver 4, فاقد قيد التحقيق 2");
    ok(((await mgr.from("tasks").select("id").eq("ref_id", t1).eq("type", "incident")).data ?? []).length === 1, "the manager gets an incident task for the shortage");
    ok(((await admin.from("tasks").select("id").eq("ref_id", t1).eq("type", "incident")).data ?? []).length >= 1, "the admin gets one too");
    ok(((await mgr.from("notifications").select("id").eq("kind", "transfer_partial")).data ?? []).length >= 1, "an urgent notification is sent");
    ok(((await driver.from("tasks").select("id").eq("ref_id", t1).eq("type", "receive").eq("status", "open")).data ?? []).length === 0, "the receive task closed");
    const again = await driver.rpc("respond_transfer", { p_id: t1, p_decision: "full" });
    ok(err(again).includes("NOT_PENDING"), "a confirmed transfer cannot be answered again", err(again));
    const chain = (await service.from("transfers").select("chain_id").eq("id", t1).single()).data.chain_id;

    // --- the driver hands over to the engineer: his task stays open until the engineer confirms
    const ho = await driver.rpc("create_transfer", { p_type: "handover", p_from: driverHolder, p_to_kind: "user", p_to_ref: ids.engineer, p_to_project: proj["بركة 24"], p_confirmer: null, p_chain: chain, p_lines: L(itemA, 3) });
    ok(!ho.error, "driver hands over 3 to the engineer (سلّمت لفلان)", ho.error?.message);
    const t2 = ho.data.id;
    ok((await service.from("transfers").select("chain_id, parent_id").eq("id", t2).single()).data.chain_id === chain, "the handover continues the same chain");
    ok(((await driver.from("tasks").select("id").eq("ref_id", t2).eq("type", "deliver").eq("status", "open")).data ?? []).length === 1, "the driver's task stays open");
    const fin0 = await driver.rpc("finish_operation", { p_task: (await driver.from("tasks").select("id").eq("type", "return").eq("ref_id", chain).eq("status", "open").single()).data.id });
    ok(err(fin0).includes("PENDING_OUT"), "cannot finish while a handover is unconfirmed", err(fin0));
    ok(!(await eng.rpc("respond_transfer", { p_id: t2, p_decision: "full" })).error, "the engineer confirms in full");
    ok(((await driver.from("tasks").select("id").eq("ref_id", t2).eq("status", "open")).data ?? []).length === 0, "the driver's task closes once the engineer confirms");
    const engHolder = await holderId("user", ids.engineer, proj["بركة 24"]);
    ok((await qty(engHolder, itemA)) === 3 && (await qty(driverHolder, itemA)) === 1, "balances: engineer 3, driver 1");

    // --- consume, return surplus, finish
    const asset = await eng.rpc("consume_goods", { p_holder: engHolder, p_lines: L(itemT, 1) });
    ok(err(asset).length > 0, "assets cannot be consumed");
    const engTask = (await eng.from("tasks").select("id").eq("type", "return").eq("ref_id", chain).eq("status", "open").single()).data;
    ok(!!engTask, "the engineer has an open custody task");
    const open = await eng.rpc("finish_operation", { p_task: engTask.id });
    ok(err(open).includes("OPEN_BALANCE"), "cannot finish with consumables left", err(open));
    ok(!!(await guard.rpc("consume_goods", { p_holder: engHolder, p_lines: L(itemA, 1) })).error, "a stranger cannot consume someone's custody");
    ok(!(await eng.rpc("consume_goods", { p_holder: engHolder, p_lines: L(itemA, 3) })).error, "the engineer records consumption of 3");
    ok((await qty(engHolder, itemA)) === 0, "his balance is 0");
    ok(!(await eng.rpc("finish_operation", { p_task: engTask.id })).error, "إنهاء العملية works once nothing is left");
    const ret = await driver.rpc("create_transfer", { p_type: "return", p_from: driverHolder, p_to_kind: "warehouse", p_to_ref: wh, p_to_project: null, p_confirmer: null, p_chain: chain, p_lines: L(itemA, 1) });
    ok(!ret.error, "the driver returns the surplus to the warehouse", ret.error?.message);
    ok(!(await keeper.rpc("respond_transfer", { p_id: ret.data.id, p_decision: "full" })).error, "the keeper confirms the return");
    ok((await qty(whHolder, itemA)) === 5, "warehouse back to 5");
    const dTask = (await driver.from("tasks").select("id").eq("type", "return").eq("ref_id", chain).eq("status", "open").single()).data;
    ok(!(await driver.rpc("finish_operation", { p_task: dTask.id })).error, "the driver finishes the operation");
    ok((await service.from("transfers").select("status").eq("id", chain).single()).data.status === "closed", "the root transfer is closed");

    // --- reject and cancel
    const i2 = await keeper.rpc("create_transfer", { p_type: "issue", p_from: whHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 1) });
    const rej0 = await driver.rpc("respond_transfer", { p_id: i2.data.id, p_decision: "reject" });
    ok(err(rej0).includes("NOTE_REQUIRED"), "a rejection needs a note");
    const rej = await driver.rpc("respond_transfer", { p_id: i2.data.id, p_decision: "reject", p_note: "تالفة" });
    ok(rej.data?.status === "rejected" && (await qty(whHolder, itemA)) === 5, "a rejection leaves the goods with the sender");
    const i3 = await keeper.rpc("create_transfer", { p_type: "issue", p_from: whHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 1) });
    ok(!!(await guard.rpc("cancel_transfer", { p_id: i3.data.id })).error, "a stranger cannot cancel");
    ok(!(await keeper.rpc("cancel_transfer", { p_id: i3.data.id })).error, "the sender can cancel a pending transfer");

    // --- admin only: correction and custody move
    ok(!!(await keeper.rpc("admin_correct", { p_holder: whHolder, p_item: itemA, p_cond: "new", p_delta: -1, p_reason: "x" })).error, "keeper cannot post a correction");
    ok(err(await admin.rpc("admin_correct", { p_holder: whHolder, p_item: itemA, p_cond: "new", p_delta: -1, p_reason: "" })).includes("REASON_REQUIRED"), "a correction needs a reason");
    ok(!(await admin.rpc("admin_correct", { p_holder: whHolder, p_item: itemA, p_cond: "new", p_delta: -1, p_reason: "جرد" })).error && (await qty(whHolder, itemA)) === 4, "admin correction -1 → 4");
    ok(!!(await eng.rpc("custody_move", { p_from: whHolder, p_to: driverHolder, p_lines: L(itemA, 1), p_reason: "x" })).error, "employee cannot move custody");
    ok(!(await admin.rpc("custody_move", { p_from: whHolder, p_to: driverHolder, p_lines: L(itemA, 1), p_reason: "نقل" })).error && (await qty(driverHolder, itemA)) === 1, "admin moves custody with a reason");
    const rcpt = await driver.rpc("transfer_receipt", { p_id: t2 });
    ok(rcpt.data?.doc_no?.startsWith("HO-") && rcpt.data.lines.length === 1, "the receipt data is available to the people involved", rcpt.error?.message);
    ok((await guard.rpc("transfer_receipt", { p_id: t2 })).data === null, "and hidden from a stranger");
    const rec = (await driver.rpc("allowed_receivers")).data ?? [];
    ok(rec.some((r) => r.ref === ids.engineer), "the driver's receiver list includes site staff");
  } finally {
    await service.from("settings").update({ value: custodyBefore }).eq("key", "custody");
    await cleanup();
  }
}
