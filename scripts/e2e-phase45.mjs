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
const toolId = await mk(TOOL, "asset");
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
  // the "فاقد قيد التحقيق" holder is created by the first shortage (a custody reset removes it)
  const loss = (await service.from("holders").select("id").eq("kind", "loss").single()).data.id;
  ok((await stock(loss, consId)) === 3, "3 parked in فاقد قيد التحقيق");
  const sh = (await service.from("incidents").select("id").eq("transfer_id", t).single()).data.id;
  await admin.goto(`/reports/${sh}`);
  ok((await admin.text()).includes("نقص عند الاستلام"), "the shortage shows as an incident");
  await admin.click("إغلاق البلاغ", "button");
  await admin.fill("ملاحظة الإغلاق", "ضاع فعلاً");
  await sub(admin);
  ok(await admin.waitForText("تم إغلاق البلاغ"), "shortage closed");
  ok((await stock(loss, consId)) === 0, "written off: the loss holder is empty");

  console.log("4. Admin adds a rule and copies it");
  await admin.goto("/rules");
  await admin.click("إضافة قاعدة", "button");
  await choose(admin, "المادة", CONS);
  await choose(admin, "نموذج الشقة", apt.apartment_types.name);
  await admin.fill("الكمية المتوقعة", "100");
  await sub(admin);
  ok(await admin.waitForText("تم حفظ القاعدة"), "rule saved");
  if (otherType) {
    await admin.click("نسخ من نموذج إلى آخر", "button");
    await choose(admin, "من نموذج", apt.apartment_types.name);
    await choose(admin, "إلى نموذج", otherType.name);
    await sub(admin);
    ok(await admin.waitForText("تم نسخ"), "copied to another model");
  }

  console.log("5. Engineer requests: green auto, yellow needs approval, red warns");
  await eng.goto("/requests");
  await eng.click("طلب مواد جديد", "button");
  await sleep(1200);
  const tgt = `apartment|${apt.id}`;
  await choose(eng, "الشقة أو الطابق", tgt, true);
  await choose(eng, "المادة", CONS);
  await eng.fill("الكمية (حبة)", "50");
  await eng.waitForText("ضمن المعدل", 10000);
  ok((await eng.text()).includes("ضمن المعدل"), "50 of 100 shows green live");
  await eng.fill("الكمية (حبة)", "130");
  await eng.waitForText("تجاوز كبير", 10000);
  ok((await eng.text()).includes("تجاوز كبير"), "130 of 100 shows red live");
  await eng.fill("الكمية (حبة)", "50");
  await sleep(2500);
  await sub(eng);
  ok(await eng.waitForText("تم اعتماد الطلب", 15000), "green request approved automatically");
  const r1 = (await service.from("material_requests").select("id, status").eq("apartment_id", apt.id).order("created_at", { ascending: false }).limit(1).single()).data;
  ok(r1.status === "approved", "status approved");

  await eng.goto("/requests");
  await eng.click("طلب مواد جديد", "button");
  await sleep(1200);
  await choose(eng, "الشقة أو الطابق", tgt, true);
  await choose(eng, "المادة", CONS);
  await eng.fill("الكمية (حبة)", "60");
  await sleep(2500);
  ok((await eng.text()).includes("تجاوز بسيط"), "cumulative 110% shows yellow");
  await sub(eng);
  ok(await eng.waitForText("للاعتماد"), "yellow request sent for approval");
  const r2 = (await service.from("material_requests").select("id, status").eq("apartment_id", apt.id).order("created_at", { ascending: false }).limit(1).single()).data;
  ok(r2.status === "pending_approval", "pending approval");

  console.log("6. Approver approves in one tap");
  await pm.login("mgr.projects");
  await pm.goto("/home");
  ok((await pm.text()).includes("اعتماد طلب مواد"), "approval card in شاشتي");
  await pm.click("موافقة", "button");
  ok(await pm.waitForText("تم اعتماد الطلب"), "approved");
  ok((await service.from("material_requests").select("status").eq("id", r2.id).single()).data.status === "approved", "status approved");

  console.log("7. Keeper issues; engineer confirms, returns surplus damaged/lost shown apart, closes");
  await keeper.login("keeper");
  await keeper.goto(`/requests/${r1.id}`);
  await keeper.click("تسليم الطلب", "button");
  ok(await keeper.waitForText("تم التسليم"), "issued");
  await eng.goto("/home");
  await eng.click("سليم", "button");
  ok(await eng.waitForText("تم تأكيد الاستلام"), "engineer confirms receipt");
  ok((await service.from("material_requests").select("status").eq("id", r1.id).single()).data.status === "in_use", "request in use");
  const aptHolder = await holderOf("apartment", "apartment_id", apt.id, proj);
  const dmg = (await service.from("transfers").insert({ doc_no: "TEST-45-D", type: "return", from_holder: aptHolder, to_holder: whHolder, status: "confirmed", material_request_id: r1.id, confirmed_at: new Date().toISOString() }).select("id").single()).data.id;
  await service.from("transfer_lines").insert({ transfer_id: dmg, item_id: consId, unit_id: unit, qty: 4, qty_received: 4, condition: "damaged" });
  await eng.goto(`/requests/${r1.id}`);
  await eng.click("إرجاع فائض للمستودع", "button");
  await choose(eng, "المستلم", "المستودع الرئيسي");
  await choose(eng, "المادة", CONS);
  await eng.fill("الكمية", "5");
  await sub(eng);
  ok(await eng.waitForText("تم الإرسال"), "surplus return sent", await eng.evaluate("[...document.querySelectorAll('[role=alert]')].map(e=>e.innerText).join(' / ')"));
  await keeper.goto("/home");
  await keeper.click("سليم", "button");
  ok(await keeper.waitForText("تم تأكيد الاستلام"), "keeper confirms the return");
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
  for (const p of [eng, admin, pm, keeper, phone]) p.close();
  await cleanup();
  await service.from("notifications").delete().gte("created_at", started);
}

console.log(failed ? `\n${failed} e2e check(s) FAILED` : "\nAll Phase 4+5 e2e checks passed ✓");
await cleanupDb({ emptyLedger: false });
process.exit(failed ? 1 : 0);
