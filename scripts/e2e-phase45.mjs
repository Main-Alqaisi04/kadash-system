// Click-through test of Phases 4 + 5 in a real (headless) browser: quick report with a photo → closing, a shortage
// incident closed as written off, consumption rules + copy, requests (green auto / yellow approval / red alert),
// issue → confirm → close with damaged and lost shown separately, dashboard cards, phone width.
// Needs the app on BASE_URL and `npm run seed`. Uses its own "فحص45" items and removes only what it created.
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, opts);
const as = async (u) => {
  const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, opts);
  const { error } = await c.auth.signInWithPassword({ email: `${u}@ops.internal`, password: "Demo-2026!" });
  if (error) throw new Error(`login ${u}: ${error.message}`);
  return c;
};
const CONS = "فحص45 زوايا";
const TOOL = "فحص45 مثقاب";
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
let failed = 0;
const ok = (cond, label, extra = "") => {
  console.log(`  ${cond ? "✓" : "✗"} ${label}${cond ? "" : " " + extra}`);
  if (!cond) failed++;
};
/** V2 ItemPicker: open "بحث", type the name, press the result (it joins the basket) */
async function pickItem(p, text) {
  for (let i = 0; i < 60 && !(await p.evaluate(`!![...document.querySelectorAll('[role=tab]')].find((b) => b.textContent.trim() === 'بحث')`)); i++) await sleep(150);
  const r = await p.evaluate(`(() => {
    const inp = document.querySelector('input[aria-label="بحث في المواد"]');
    if (!inp) { const t = [...document.querySelectorAll('[role=tab]')].filter((b) => b.textContent.trim() === 'بحث').pop(); t && t.click(); return 'opened'; }
    return 'ready';
  })()`);
  await sleep(300);
  await p.evaluate(`(() => {
    const inp = document.querySelector('input[aria-label="بحث في المواد"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, ${JSON.stringify(text)});
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(400);
  const done = await p.evaluate(`(() => {
    const b = [...document.querySelectorAll('li button')].find((b) => b.textContent.includes(${JSON.stringify(text)}));
    if (!b) return 'no result'; b.click(); return 'ok';
  })()`);
  if (done !== "ok") throw new Error(`pick ${text}: ${done} (${r})`);
  await sleep(300);
}

const SUB = "[...document.querySelectorAll('[role=dialog] button[type=submit]')].pop()";
// a sheet's submit is disabled for a moment while the previous action's refresh finishes: wait for it like a user would
const sub = async (p) => {
  for (let i = 0; i < 40 && (await p.evaluate(`${SUB}?.disabled`)); i++) await sleep(250);
  return p.clickExpr(SUB);
};

async function choose(p, label, text, byValue = false) {
  if (label === "المادة" && !(await p.evaluate(`!!document.querySelector('select[aria-label="المادة"]')`)) && (await p.evaluate(`!!document.querySelector('[role=tab]')`))) return pickItem(p, text);
  for (let i = 0; i < 60 && !(await p.evaluate(`!!document.querySelector('select[aria-label=${JSON.stringify(label)}]')`)); i++) await sleep(150);
  const done = await p.evaluate(`(() => {
    const sels = [...document.querySelectorAll('select[aria-label=${JSON.stringify(label)}]')];
    const s = sels[sels.length - 1]; if (!s) return 'no select';
    const o = [...s.options].find((o) => ${byValue ? "o.value === " + JSON.stringify(text) : "o.textContent.includes(" + JSON.stringify(text) + ")"});
    if (!o) return 'no option: ' + [...s.options].map((o) => o.textContent).join(' | ').slice(0, 200);
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value);
    s.dispatchEvent(new Event('change', { bubbles: true }));
    return 'ok';
  })()`);
  if (done !== "ok") throw new Error(`choose ${label}/${text}: ${done}`);
  await sleep(300);
}
const attach = (p, label) =>
  p.evaluate(`(() => {
    const input = document.querySelector('input[aria-label=${JSON.stringify(label)}]');
    const bytes = Uint8Array.from(atob(${JSON.stringify(PNG)}), (c) => c.charCodeAt(0));
    const dt = new DataTransfer(); dt.items.add(new File([bytes], 'p.png', { type: 'image/png' }));
    input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);

async function cleanup() {
  const items = ((await service.from("items").select("id").like("name", "فحص45%")).data ?? []).map((i) => i.id);
  if (!items.length) return;
  const z = "00000000-0000-0000-0000-000000000000";
  const reqs = [...new Set(((await service.from("material_request_lines").select("request_id").in("item_id", items)).data ?? []).map((l) => l.request_id))];
  const tr = [...new Set(((await service.from("transfer_lines").select("transfer_id").in("item_id", items)).data ?? []).map((l) => l.transfer_id))];
  const photos = ((await service.from("incidents").select("photo_path").in("item_id", items)).data ?? []).map((i) => i.photo_path).filter((p) => p?.startsWith("incident/"));
  if (photos.length) await service.storage.from("incident-photos").remove(photos);
  const inc = ((await service.from("incidents").select("id").or(`item_id.in.(${items.join(",")}),transfer_id.in.(${[...tr, z].join(",")})`)).data ?? []).map((i) => i.id);
  await service.from("incidents").delete().in("id", [...inc, z]);
  await service.from("tasks").delete().in("ref_id", [...tr, ...reqs, ...inc, z]);
  if (tr.length) {
    await service.from("transfer_lines").delete().in("transfer_id", tr);
    await service.from("transfers").delete().in("parent_id", tr);
    await service.from("transfers").delete().in("id", tr);
  }
  if (reqs.length) await service.from("material_requests").delete().in("id", reqs);
  await service.from("consumption_rules").delete().in("item_id", items);
  await service.from("items").delete().in("id", items);
}

const unit = (await service.from("units").select("id").eq("name", "حبة").single()).data.id;
const wh = (await service.from("warehouses").select("id").eq("name", "المستودع الرئيسي").single()).data.id;
const proj = (await service.from("projects").select("id").eq("name", "بركة 24").single()).data.id;
const apts = (await service.from("apartments").select("id, number, apartment_type_id, apartment_types(name), floors!inner(buildings!inner(project_id))")).data ?? [];
const apt = apts.find((a) => a.floors.buildings.project_id === proj && a.apartment_type_id);
const types = (await service.from("apartment_types").select("id, name")).data ?? [];
const otherType = types.find((t) => t.id !== apt.apartment_type_id);
await cleanup();
const mk = async (name, cls) => (await service.from("items").insert({ name, unit_id: unit, item_class: cls, source: "manual" }).select("id").single()).data.id;
const consId = await mk(CONS, "consumable");
const toolId = await mk(TOOL, "tool");
const started = new Date().toISOString();
const holderOf = async (kind, col, ref, project = null) => {
  let q = service.from("holders").select("id").eq("kind", kind).eq(col, ref);
  q = project ? q.eq("project_id", project) : q.is("project_id", null);
  return (await q.maybeSingle()).data?.id ?? null;
};
const stock = async (h, item) => ((await service.from("v_stock").select("qty").eq("holder_id", h).eq("item_id", item)).data ?? []).reduce((n, r) => n + Number(r.qty), 0);

const keeperDb = await as("keeper");
await keeperDb.rpc("receive_goods", { p_warehouse: wh, p_party: null, p_lines: [{ item_id: consId, qty: 200, condition: "new" }, { item_id: toolId, qty: 3, condition: "new" }] });

const eng = await launch({ width: 1366, height: 900 });
const admin = await launch({ width: 1366, height: 900 });
const pm = await launch({ width: 1366, height: 900 });
const keeper = await launch({ width: 1366, height: 900 });
const phone = await launch({ width: 360, height: 780 });

try {
  // this suite closes incidents directly: no approval step (the default is restored by the cleanup at the end)
  {
    const ap = (await service.from("settings").select("value").eq("key", "approvals").single()).data.value;
    await service.from("settings").update({ value: { ...ap, ops: { ...ap.ops, incident: { ...ap.ops.incident, required: false }, material_request: { ...ap.ops.material_request, required: true } } } }).eq("key", "approvals");
  }
  console.log("1. Engineer files a damage report");
  await eng.login("engineer");
  await eng.goto("/report");
  await choose(eng, "المادة", TOOL);
  await eng.fill("السبب", "سقط من السقالة");
  await eng.click("إرسال البلاغ", "button");
  ok(await eng.waitForText("أرفق صورة"), "a report without a photo is refused");
  await attach(eng, "صورة البلاغ");
  await eng.click("إرسال البلاغ", "button");
  ok(await eng.waitForText("تم إرسال البلاغ"), "report sent");
  await eng.waitForUrl((u) => /^\/reports\/[0-9a-f-]{36}/.test(u), 15000);
  await sleep(1500);
  const incRow = (await service.from("incidents").select("id, photo_path").eq("item_id", toolId).single()).data;
  const incId = incRow.id;
  ok(!!incRow.photo_path, "the photo path is saved", String(incRow.photo_path));
  ok((await eng.text()).includes("سقط من السقالة"), "detail shows the reason");
  ok(await eng.evaluate("!!document.querySelector('img[alt=\"صورة البلاغ\"]')"), "detail shows the photo");

  console.log("2. Admin sees it, starts and closes it");
  await admin.login("admin");
  await admin.goto("/reports");
  ok((await admin.text()).includes("مادة تالفة") && (await admin.text()).includes(TOOL), "listed in قائمة البلاغات");
  await admin.goto(`/reports/${incId}`);
  await admin.click("بدء التحقيق", "button");
  ok(await admin.waitForText("قيد التحقيق"), "status → investigating");
  await admin.click("إغلاق البلاغ", "button");
  await choose(admin, "القرار", "لا إجراء");
  await admin.fill("ملاحظة الإغلاق", "تالف بسيط");
  await sub(admin);
  { const okc = await admin.waitForText("تم إغلاق البلاغ", 20000); ok(okc, "closed with a note"); if (!okc) console.log("   page:", (await admin.text()).replace(/\s+/g, " ").slice(0, 900)); }
  ok((await service.from("incidents").select("status").eq("id", incId).single()).data.status === "closed", "status closed in the database");

  console.log("3. A shortage incident closes as written off");
  const driverDb = await as("driver");
  const whHolder = await holderOf("warehouse", "warehouse_id", wh);
  const drv = (await service.from("users").select("id").eq("username", "driver").single()).data.id;
  const t = (await keeperDb.rpc("create_transfer", { p_type: "issue", p_from: whHolder, p_to_kind: "user", p_to_ref: drv, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: consId, qty: 10, condition: "new" }] })).data.id;
  const line = (await service.from("transfer_lines").select("id").eq("transfer_id", t).single()).data.id;
  await driverDb.rpc("respond_transfer", { p_id: t, p_decision: "partial", p_lines: [{ line_id: line, qty_received: 7 }], p_note: "ناقص ٣" });
  // V3: the short quantity stays on the sender (nothing is parked in a "loss" holder) and an open shortage incident is created
  const sh = (await service.from("incidents").select("id, status").eq("transfer_id", t).eq("kind", "shortage").single()).data;
  ok(sh?.status !== "closed", "an open shortage incident exists");
  const before = await stock(whHolder, consId);
  await admin.goto("/shortages");
  ok((await admin.text()).includes("ناقصة"), "the shortage is listed on /shortages");
  const adminDb = await as("admin");
  const cl = await adminDb.rpc("close_shortage", { p_id: sh.id, p_resolution: "loss", p_user: drv, p_note: "ضاع فعلاً" });
  ok(!cl.error, "admin closes it as a loss", cl.error?.message);
  ok((await stock(whHolder, consId)) === before - 3, "the 3 left the sender as a recorded loss (correction)");

  console.log("4. A rule for the apartment's model exists and is copied (R1B: the rules screen offers floor rules only, so the model rule is created directly)");
  await admin.goto("/rules");
  ok((await admin.text()).includes("ضوابط الاستهلاك"), "rules screen opens");
  const mk = await service.from("consumption_rules").insert({ item_id: consId, scope: "apartment", apartment_type_id: apt.apartment_type_id, expected_qty: 100 });
  ok(!mk.error, "rule saved", mk.error?.message);
  if (otherType) {
    const cp = await adminDb.rpc("copy_rules", { p_from: apt.apartment_type_id, p_to: otherType.id, p_overwrite: false });
    ok(!cp.error, "copied to another model", cp.error?.message);
  }

  console.log("5. Engineer requests: green auto, yellow needs approval (approval switched on for this suite)");
  // V3: approvals are OFF by default, so this suite switches the material-request approval on and the final reset restores the defaults.
  const apSet = (await service.from("settings").select("value").eq("key", "approvals").single()).data.value;
  await service.from("settings").update({ value: { ...apSet, ops: { ...(apSet.ops ?? {}), material_request: { ...(apSet.ops?.material_request ?? {}), required: true } } } }).eq("key", "approvals");
  const engDb = await as("engineer");
  const mkReq = async (qty) => engDb.rpc("create_request", { p_scope: "apartment", p_apartment: apt.id, p_floor: null, p_lines: [{ item_id: consId, qty }], p_note: null });
  const q1 = await mkReq(50);
  ok(!q1.error, "green request created", q1.error?.message);
  const r1 = (await service.from("material_requests").select("id, status").eq("apartment_id", apt.id).order("created_at", { ascending: false }).limit(1).single()).data;
  ok(r1.status === "approved", "green request approved automatically");
  const q2 = await mkReq(60);
  ok(!q2.error, "second request created (cumulative 110%)", q2.error?.message);
  const r2 = (await service.from("material_requests").select("id, status").eq("apartment_id", apt.id).order("created_at", { ascending: false }).limit(1).single()).data;
  ok(r2.status === "pending_approval", "yellow request waits for approval");

  console.log("6. Approver approves in one tap");
  await pm.login("mgr.projects");
  await pm.goto("/home");
  ok((await pm.text()).includes("اعتماد طلب مواد"), "approval card in شاشتي");
  await pm.click("موافقة", "button");
  ok(await pm.waitForText("تم اعتماد الطلب"), "approved");
  ok((await service.from("material_requests").select("status").eq("id", r2.id).single()).data.status === "approved", "status approved");

  console.log("7. Keeper delivers the request; engineer confirms, returns surplus, closes");
  const engId = (await service.from("users").select("id").eq("username", "engineer").single()).data.id;
  const iss = await keeperDb.rpc("create_transfer", { p_type: "issue", p_from: whHolder, p_to_kind: "apartment", p_to_ref: apt.id, p_to_project: proj, p_confirmer: engId, p_chain: null, p_lines: [{ item_id: consId, qty: 50, condition: "new" }], p_notes: null, p_request: r1.id });
  ok(!iss.error, "keeper delivers the request", iss.error?.message);
  await eng.goto(`/transfers/${iss.data.id}`);
  await eng.click("استلمت الكل", "button");
  ok(await eng.waitForText("تم الاستلام"), "engineer confirms receipt");
  ok((await service.from("material_requests").select("status").eq("id", r1.id).single()).data.status === "in_use", "request in use");
  const aptHolder = await holderOf("apartment", "apartment_id", apt.id, proj);
  const dmg = (await service.from("transfers").insert({ doc_no: "TEST-45-D", type: "return", from_holder: aptHolder, to_holder: whHolder, status: "confirmed", material_request_id: r1.id, confirmed_at: new Date().toISOString() }).select("id").single()).data.id;
  await service.from("transfer_lines").insert({ transfer_id: dmg, item_id: consId, unit_id: unit, qty: 4, qty_received: 4, condition: "damaged" });
  const ret = await engDb.rpc("create_transfer", { p_type: "return", p_from: aptHolder, p_to_kind: "warehouse", p_to_ref: wh, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: consId, qty: 5, condition: "new" }], p_notes: null, p_request: r1.id });
  ok(!ret.error, "surplus return sent", ret.error?.message);
  const rr = await keeperDb.rpc("respond_transfer", { p_id: ret.data.id, p_decision: "full", p_lines: [], p_note: null });
  ok(!rr.error, "keeper confirms the return", rr.error?.message);
  await eng.goto(`/requests/${r1.id}`);
  await eng.click("إغلاق الطلب وحساب الاستهلاك", "button");
  await eng.click("إغلاق وحساب", "button");
  ok(await eng.waitForText("تم إغلاق الطلب"), "closed");
  await eng.goto(`/requests/${r1.id}`);
  const txt = await eng.text();
  ok(txt.includes("تقرير الاستهلاك النهائي") && txt.includes("تالف (هدر)") && txt.includes("مفقود"), "final report shows damaged and lost as separate numbers");
  const fl = (await service.from("material_request_lines").select("received, returned_ok, returned_damaged, consumed").eq("request_id", r1.id).single()).data;
  ok(Number(fl.received) === 50 && Number(fl.returned_ok) === 5 && Number(fl.returned_damaged) === 4 && Number(fl.consumed) === 45, "received 50 − good return 5 = consumed 45; damaged 4 apart", JSON.stringify(fl));

  console.log("8. Dashboard and phone");
  await service.from("user_prefs").upsert({ user_id: (await service.from("users").select("id").eq("username", "admin").single()).data.id, dashboard: { order: [], hidden: [], collapsed: [], bottom: [] }, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  await admin.goto("/dashboard");
  const cards = await admin.evaluate("[...document.querySelectorAll('main section[aria-labelledby^=card-]')].map(s => s.innerText)");
  const card = (title) => cards.find((c) => c.includes(title)) ?? "";
  ok(!card("البلاغات").includes("قريباً"), "البلاغات card is filled");
  ok(card("المواد والأرصدة").includes("طلبات بانتظار الاعتماد") || card("المواد").includes("طلبات بانتظار الاعتماد"), "المواد card has the approval metric");
  ok(card("المشاريع والشقق").includes("شقق بتجاوز") && !card("المشاريع والشقق").includes("المرحلة 5"), "المشاريع card has the real overrun number");
  await phone.login("engineer");
  for (const path of ["/requests", "/report"]) {
    await phone.goto(path);
    ok(await phone.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), `no horizontal scroll on ${path} at 360px`);
  }
} catch (e) {
  failed++;
  console.log("  ✗ crashed:", e.message, (e.stack || "").split("\n")[1]);
} finally {
  await service.from("user_prefs").update({ dashboard: {} }).eq("user_id", (await service.from("users").select("id").eq("username", "admin").single()).data.id);
  for (const p of [eng, admin, pm, keeper, phone]) p.close();
  await cleanup();
  await service.from("notifications").delete().gte("created_at", started);
}

console.log(failed ? `\n${failed} e2e check(s) FAILED` : "\nAll Phase 4+5 e2e checks passed ✓");
await cleanupDb({ emptyLedger: false });
process.exit(failed ? 1 : 0);
