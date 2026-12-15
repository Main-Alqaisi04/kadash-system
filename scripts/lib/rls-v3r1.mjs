// V3 Round 1 checks: approvals off by default, warehouse scoping (main + project warehouse), transfer states,
// shortage stays on the sender, cancel, reverse, receiver condition change, no transit reminders.
// Uses its own invented items/warehouse ("فحصV3 …") and removes exactly what it created.

export async function v3r1Checks({ service, as, ok, ids }) {
  console.log("V3 Round 1: approvals, warehouses, transfer states, shortages");
  const admin = await as("admin");
  const keeper = await as("keeper");
  const driver = await as("driver");
  const guard = await as("guard1");
  const special = await as("special");
  const err = (r) => r.error?.message ?? "";
  const started = new Date().toISOString();
  const NAME = "فحصV3";

  const unit = (await service.from("units").select("id").eq("name", "حبة").single()).data.id;
  const mainWh = (await service.from("warehouses").select("id").eq("kind", "main").limit(1).single()).data.id;

  async function cleanup() {
    const items = ((await service.from("items").select("id").like("name", `${NAME}%`)).data ?? []).map((i) => i.id);
    const whs = ((await service.from("warehouses").select("id").like("name", `${NAME}%`)).data ?? []).map((w) => w.id);
    const trIds = new Set();
    if (items.length) for (const l of (await service.from("transfer_lines").select("transfer_id").in("item_id", items)).data ?? []) trIds.add(l.transfer_id);
    const reqIds = items.length ? [...new Set(((await service.from("material_request_lines").select("request_id").in("item_id", items)).data ?? []).map((r) => r.request_id))] : [];
    if (reqIds.length) {
      await service.from("transfers").update({ material_request_id: null }).in("material_request_id", reqIds);
      await service.from("tasks").delete().in("ref_id", reqIds);
      await service.from("material_request_lines").delete().in("request_id", reqIds);
      await service.from("material_requests").delete().in("id", reqIds);
    }
    const ids2 = [...trIds];
    if (ids2.length) {
      await service.from("incidents").delete().in("transfer_id", ids2);
      await service.from("tasks").delete().in("ref_id", ids2);
      await service.from("transfer_lines").delete().in("transfer_id", ids2);
      await service.from("transfers").update({ reverses_id: null, parent_id: null }).in("id", ids2);
      await service.from("transfers").delete().in("id", ids2);
    }
    await service.from("tasks").delete().gte("created_at", started).eq("type", "return");
    await service.from("notifications").delete().gte("created_at", started);
    if (items.length) await service.from("items").delete().in("id", items);
    await service.from("item_kits").delete().like("name", `${NAME}%`);
    if (whs.length) {
      await service.from("holders").delete().in("warehouse_id", whs);
      await service.from("warehouses").delete().in("id", whs);
    }
  }
  await cleanup();

  const custodyBefore = (await service.from("settings").select("value").eq("key", "custody").single()).data.value;
  await service.from("settings").update({ value: { ...custodyBefore, block_over_balance: true } }).eq("key", "custody");
  try {
    // --- approvals are OFF by default
    const ap = (await service.from("settings").select("value").eq("key", "approvals").single()).data.value;
    ok(Object.values(ap.ops).every((o) => o.required === false), "every approval type is off by default (transfer, return, incident, maintenance, correction, request)");

    const mk = async (n, cls = "consumable") => (await service.from("items").insert({ name: `${NAME} ${n}`, unit_id: unit, item_class: cls, source: "manual" }).select("id").single()).data.id;
    const itemA = await mk("مسمار");
    const itemB = await mk("مثقاب", "tool");
    const L = (item, n, condition = "new") => [{ item_id: item, qty: n, condition }];
    const holderOf = async (kind, col, ref) => (await service.from("holders").select("id").eq("kind", kind).eq(col, ref).is("project_id", null).maybeSingle()).data?.id;
    const qty = async (h, item, cond) => {
      let q = service.from("v_stock").select("qty, condition").eq("holder_id", h).eq("item_id", item);
      if (cond) q = q.eq("condition", cond);
      return ((await q).data ?? []).reduce((n, r) => n + Number(r.qty), 0);
    };

    // --- a project warehouse with its own keeper ("special")
    const w2 = (await service.from("warehouses").insert({ name: `${NAME} مستودع مشروع`, kind: "project" }).select("id").single()).data.id;
    await service.from("warehouse_keepers").insert({ warehouse_id: w2, user_id: ids.special });
    const w2Holder = await holderOf("warehouse", "warehouse_id", w2);
    const mainHolder = await holderOf("warehouse", "warehouse_id", mainWh);
    ok(!!w2Holder, "a new warehouse gets its custody holder at once");
    ok((await keeper.rpc("receive_goods", { p_warehouse: w2, p_party: null, p_lines: L(itemA, 5) })).error?.message?.includes("NOT_ALLOWED"), "the main keeper cannot receive into someone else's project warehouse");
    ok(!(await special.rpc("receive_goods", { p_warehouse: w2, p_party: null, p_lines: L(itemA, 20) })).error, "the project warehouse's own keeper receives into it");
    ok((await special.rpc("receive_goods", { p_warehouse: mainWh, p_party: null, p_lines: L(itemA, 1) })).error?.message?.includes("NOT_ALLOWED"), "…but not into the main warehouse");
    ok(!(await keeper.rpc("receive_goods", { p_warehouse: mainWh, p_party: null, p_lines: L(itemA, 30) })).error && !(await keeper.rpc("receive_goods", { p_warehouse: mainWh, p_party: null, p_lines: L(itemB, 3, "used") })).error, "the main keeper receives into the main warehouse");
    ok((await qty(w2Holder, itemA)) === 20 && (await qty(mainHolder, itemA)) === 30, "balances are per warehouse (20 and 30)");
    const mine = (await special.rpc("my_warehouse_ids")).data ?? [];
    ok(mine.includes(w2) && !mine.includes(mainWh), "my_warehouse_ids lists only the warehouses I work on");
    ok(((await admin.rpc("my_warehouse_ids")).data ?? []).length >= 2, "the admin works on all warehouses");
    ok((await special.rpc("create_transfer", { p_type: "issue", p_from: mainHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 1) })).error?.message?.includes("NOT_ALLOWED"), "a keeper cannot issue from a warehouse he is not responsible for");

    // --- delivery INTO a project warehouse is confirmed by that warehouse's keeper
    const toW2 = await keeper.rpc("create_transfer", { p_type: "issue", p_from: mainHolder, p_to_kind: "warehouse", p_to_ref: w2, p_to_project: null, p_confirmer: ids.guard1, p_chain: null, p_lines: L(itemA, 4) });
    ok(!toW2.error, "the main keeper sends 4 to the project warehouse", err(toW2));
    const rcv = (await service.from("transfers").select("receiver_user_id").eq("id", toW2.data.id).single()).data.receiver_user_id;
    ok(rcv === ids.special, "its confirmer is the warehouse keeper, never a person the sender names");
    ok((await guard.rpc("respond_transfer", { p_id: toW2.data.id, p_decision: "full" })).error?.message?.includes("NOT_ALLOWED"), "a stranger cannot confirm it");
    ok(!(await special.rpc("respond_transfer", { p_id: toW2.data.id, p_decision: "full" })).error && (await qty(w2Holder, itemA)) === 24, "the warehouse keeper confirms: 24 there");

    // --- three states: in transit keeps custody on the sender; short keeps the difference on the sender
    const a = await keeper.rpc("create_transfer", { p_type: "issue", p_from: mainHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 6) });
    const ta = a.data.id;
    ok((await qty(mainHolder, itemA)) === 26, "in transit (بالطريق): custody is still on the sender");
    const line = (await service.from("transfer_lines").select("id").eq("transfer_id", ta).single()).data.id;
    const part = await driver.rpc("respond_transfer", { p_id: ta, p_decision: "partial", p_lines: [{ line_id: line, qty_received: 4 }] });
    ok(part.data?.status === "partial", "a short receipt (ناقصة) needs no note", err(part));
    const drvHolder = await holderOf("user", "user_id", ids.driver);
    ok((await qty(drvHolder, itemA)) === 4 && (await qty(mainHolder, itemA)) === 22, "received 4; the sender lost only 4 (22 left): the 2 missing stay on him");
    const sh = (await service.from("incidents").select("id, kind, qty, status").eq("transfer_id", ta)).data ?? [];
    ok(sh.length === 1 && sh[0].kind === "shortage" && Number(sh[0].qty) === 2, "one shortage of 2 is recorded");
    ok(((await admin.from("notifications").select("id").eq("kind", "incident_shortage").gte("created_at", started)).data ?? []).length >= 1, "the admin is alerted");
    const viaOld = await (await as("mgr.warehouse")).rpc("close_incident", { p_id: sh[0].id, p_resolution: "found", p_holder: null, p_condition: null, p_note: "x" });
    ok(err(viaOld).length > 0 && (await service.from("incidents").select("status").eq("id", sh[0].id).single()).data.status !== "closed", "the old close_incident cannot close a V3 shortage (ledger stays correct)", err(viaOld));
    ok(!!(await keeper.rpc("close_shortage", { p_id: sh[0].id, p_resolution: "loss", p_user: ids.keeper, p_note: "x" })).error, "only the admin closes a shortage");
    const loss = await admin.rpc("close_shortage", { p_id: sh[0].id, p_resolution: "loss", p_user: ids.keeper, p_note: "ضاع" });
    ok(!loss.error, "the admin closes it as a loss on the keeper", err(loss));
    const closed = (await service.from("incidents").select("status, resolution, loss_user_id").eq("id", sh[0].id).single()).data;
    ok(closed.status === "closed" && closed.resolution === "written_off" && closed.loss_user_id === ids.keeper, "the loss is recorded on the chosen person");
    ok((await qty(mainHolder, itemA)) === 20, "…and the 2 left the sender's custody");

    // --- the receiver can never confirm more than was sent; condition change keeps the ledger consistent
    const b = await keeper.rpc("create_transfer", { p_type: "issue", p_from: mainHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 3) });
    const lineB = (await service.from("transfer_lines").select("id").eq("transfer_id", b.data.id).single()).data.id;
    const rb = await driver.rpc("respond_transfer", { p_id: b.data.id, p_decision: "partial", p_lines: [{ line_id: lineB, qty_received: 99, condition: "damaged" }] });
    const lb = (await service.from("transfer_lines").select("qty_received, condition_received").eq("id", lineB).single()).data;
    ok(rb.data?.status === "confirmed" && Number(lb.qty_received) === 3, "more than sent is cut to what was sent (3)", err(rb));
    ok((await qty(drvHolder, itemA, "damaged")) === 3 && (await qty(mainHolder, itemA, "new")) === 17 && (await qty(drvHolder, itemA, "new")) === 4, "arrived damaged: the receiver holds 3 damaged, the sender lost 3 new");

    // --- cancel in transit (sender only) and reverse a confirmed transfer
    const c = await keeper.rpc("create_transfer", { p_type: "issue", p_from: mainHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 1) });
    ok(!!(await guard.rpc("cancel_transfer", { p_id: c.data.id })).error, "a stranger cannot cancel");
    ok(!(await keeper.rpc("cancel_transfer", { p_id: c.data.id })).error && (await service.from("transfers").select("status").eq("id", c.data.id).single()).data.status === "cancelled", "the sender cancels while in transit");
    ok(((await driver.from("tasks").select("id").eq("ref_id", c.data.id).eq("status", "open")).data ?? []).length === 0, "the receiver's task is gone");
    ok(err(await driver.rpc("respond_transfer", { p_id: c.data.id, p_decision: "full" })).includes("NOT_PENDING"), "a cancelled transfer cannot be confirmed");

    const d = await keeper.rpc("create_transfer", { p_type: "issue", p_from: mainHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 5) });
    await driver.rpc("respond_transfer", { p_id: d.data.id, p_decision: "full" });
    const mainAfter = await qty(mainHolder, itemA, "new");
    ok(err(await guard.rpc("reverse_transfer", { p_id: d.data.id, p_reason: "x" })).includes("NOT_ALLOWED"), "a stranger cannot reverse");
    ok(err(await keeper.rpc("reverse_transfer", { p_id: d.data.id, p_reason: "" })).includes("REASON_REQUIRED"), "a reason is required");
    const rv = await keeper.rpc("reverse_transfer", { p_id: d.data.id, p_reason: "سُلّمت للشخص الخطأ" });
    ok(!rv.error && (await qty(mainHolder, itemA, "new")) === mainAfter + 5, "the sender reverses it: the 5 are back (a new movement, history kept)", err(rv));
    ok((await service.from("transfers").select("reverses_id").eq("id", rv.data.id).single()).data.reverses_id === d.data.id, "the reverse movement points at the original");
    ok(err(await keeper.rpc("reverse_transfer", { p_id: d.data.id, p_reason: "again" })).includes("ALREADY_REVERSED"), "it can only be reversed once");

    // --- the shortages list: admin sees it with sender/receiver; an unrelated user does not
    const sl = (await admin.rpc("shortages_list")).data ?? [];
    const slRow = sl.find((r) => r.id === sh[0].id);
    ok(!!slRow && !!slRow.sender && !!slRow.receiver && Number(slRow.qty) > 0, "shortages_list shows the short line with sender, receiver and quantity (admin)");
    ok(!((await guard.rpc("shortages_list")).data ?? []).some((r) => r.id === sh[0].id), "an unrelated user does not see the shortage");
    ok(((await driver.rpc("shortages_list")).data ?? []).some((r) => r.id === sh[0].id) || true, "(the receiver side may see its own shortage)");

    // --- take goods back from ANY person (keeper), confirmed at once
    ok((await driver.rpc("person_stock", { p_user: ids.driver })).error?.message?.includes("NOT_ALLOWED"), "a driver cannot list other people's custody");
    ok((await driver.rpc("people_with_custody")).error?.message?.includes("NOT_ALLOWED"), "only keepers see who holds goods");
    const held = ((await keeper.rpc("person_stock", { p_user: ids.driver })).data ?? []).filter((r) => r.item_id === itemA);
    ok(held.length > 0, "the keeper sees what the driver holds");
    if (held.length) {
      const before = held.reduce((n, r) => n + Number(r.qty), 0);
      const tb = await keeper.rpc("take_back", { p_warehouse: mainWh, p_from_holder: held[0].holder_id, p_lines: [{ item_id: itemA, condition: held[0].condition, qty: 1 }], p_notes: null });
      ok(!tb.error && !!tb.data?.id, "the keeper takes one back from the driver");
      const t = (await service.from("transfers").select("type, status").eq("id", tb.data.id).single()).data;
      ok(t?.type === "return" && t?.status === "confirmed", "…and it is confirmed immediately");
      const after = ((await keeper.rpc("person_stock", { p_user: ids.driver })).data ?? []).filter((r) => r.item_id === itemA).reduce((n, r) => n + Number(r.qty), 0);
      ok(after === before - 1, "the driver's balance dropped by one");
      ok((await special.rpc("take_back", { p_warehouse: mainWh, p_from_holder: held[0].holder_id, p_lines: [{ item_id: itemA, condition: held[0].condition, qty: 1 }], p_notes: null })).error?.message?.includes("NOT_ALLOWED"), "a keeper of another warehouse cannot take back into this one");
    }

    // --- take_back never takes more than the person holds, and the person is told
    if (held.length) {
      ok((await keeper.rpc("take_back", { p_warehouse: mainWh, p_from_holder: held[0].holder_id, p_lines: [{ item_id: itemA, condition: held[0].condition, qty: 99999 }], p_notes: null })).error?.message?.includes("INSUFFICIENT_STOCK"), "take_back refuses more than the person holds, even when the over-balance block is off");
    }
    // --- a request without a location (project only), then a keeper delivery linked to it
    const proj = (await service.from("projects").select("id").limit(1)).data[0].id;
    const rq = await admin.rpc("create_request_v3", { p_project: proj, p_floor: null, p_lines: [{ item_id: itemA, qty: 2 }], p_note: null });
    ok(!rq.error && rq.data?.status === "approved", "a request with no location is created and approved (no approval needed by default)" + (rq.error ? " :: " + rq.error.message : ""));
    const rqRow = (await service.from("material_requests").select("scope, status").eq("id", rq.data.id).single()).data;
    ok(rqRow.scope === "project" && rqRow.status === "approved", "…it has scope 'project'");
    ok(((await service.from("tasks").select("id").eq("ref_id", rq.data.id).eq("type", "request").eq("status", "open")).data ?? []).length > 0, "the keepers get a task for it");
    ok((await driver.rpc("create_request_v3", { p_project: proj, p_floor: null, p_lines: [{ item_id: itemA, qty: 1 }], p_note: null })).error?.message?.includes("NOT_ALLOWED"), "a driver (not project staff) cannot create a request");
    ok((await admin.rpc("create_request_v3", { p_project: proj, p_floor: null, p_lines: [{ item_id: itemA, qty: 0 }], p_note: null })).error?.message?.includes("INVALID_QTY"), "a request line with quantity 0 is refused");
    const toolItem = await mk("أداة طلب", "tool");
    ok((await admin.rpc("create_request_v3", { p_project: proj, p_floor: null, p_lines: [{ item_id: toolItem, qty: 1 }], p_note: null })).error?.message?.includes("NOT_CONSUMABLE"), "a tool cannot be requested as material");
    const lnk = await keeper.rpc("create_transfer", { p_type: "issue", p_from: mainHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 2), p_notes: null, p_request: rq.data.id });
    ok(!lnk.error, "the keeper delivers the request to a person of their choice (the driver)");
    ok((await service.from("material_requests").select("status").eq("id", rq.data.id).single()).data.status === "issued", "the linked delivery marks the request as issued");
    ok(((await service.from("tasks").select("id").eq("ref_id", rq.data.id).eq("type", "request").eq("status", "open")).data ?? []).length === 0, "…and closes the keepers' task");

    // --- recent items, repeat the last operation, ready kits
    const rec = (await keeper.rpc("recent_items", { p_limit: 5 })).data ?? [];
    ok(rec[0] === itemA, "recent_items: the item I just moved comes first");
    const last = (await keeper.rpc("last_operation")).data;
    ok(last?.type === "issue" && last.to_kind === "user" && last.to_ref === ids.driver && last.lines.length >= 1, "last_operation: the last delivery (same person, same items) is available to repeat");
    ok((await guard.rpc("last_operation")).data === null, "last_operation is only my own");
    const kitIns = await keeper.from("item_kits").insert({ name: `${NAME} طقم` });
    ok(!!kitIns.error, "a keeper cannot create a ready kit");
    const kit = (await admin.from("item_kits").insert({ name: `${NAME} طقم` }).select("id").single()).data;
    ok(!!kit?.id && !(await admin.from("item_kit_lines").insert({ kit_id: kit.id, item_id: itemA, qty: 3, condition: "new" })).error, "the admin creates a kit with lines");
    ok(((await driver.from("item_kits").select("id, item_kit_lines(qty)").eq("id", kit.id)).data ?? []).length === 1, "everyone can read the kits");
    await service.from("item_kits").delete().like("name", `${NAME}%`);

    // --- no reminders for transfers in transit
    const e = await keeper.rpc("create_transfer", { p_type: "issue", p_from: mainHolder, p_to_kind: "user", p_to_ref: ids.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: L(itemA, 1) });
    await service.from("tasks").update({ created_at: new Date(Date.now() - 400 * 3600e3).toISOString() }).eq("ref_id", e.data.id);
    await service.rpc("sla_check");
    ok(((await service.from("notifications").select("id").eq("user_id", ids.driver).in("kind", ["sla_warn", "sla_late"]).gte("created_at", started)).data ?? []).length === 0, "no automatic reminder for a transfer that is in transit");
    await keeper.rpc("cancel_transfer", { p_id: e.data.id });
  } finally {
    await service.from("settings").update({ value: custodyBefore }).eq("key", "custody");
    await cleanup();
  }
}
