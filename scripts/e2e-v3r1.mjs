// V3 Round 1 scenario, by role, at 360px, with a screenshot of every step in scripts/shots/V3-R1/.
// Needs the app on BASE_URL (npm run start) and `npm run seed`. Step 0 imports data/custody_sample.xlsx through the opening screen
// (never committed). Everything else uses its own "فحص V3" items. Always ends with the clean default state (empty ledger,
// seed accounts, password Demo-2026!, approvals off), even after a crash.
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";
import { execFileSync } from "node:child_process";

process.loadEnvFile(".env.local");
const OUT = "scripts/shots/V3-R1";
mkdirSync(OUT, { recursive: true });
const FILE = path.resolve("data/custody_sample.xlsx");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const PHOTO = path.join(tmpdir(), "v3r1-damage.png");
writeFileSync(PHOTO, PNG);

const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const as = async (u) => {
  const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email: `${u}@ops.internal`, password: "Demo-2026!" });
  if (error) throw new Error(`login ${u}: ${error.message}`);
  return c;
};
let failed = 0;
let n = 0;
const ok = (cond, label, extra = "") => {
  console.log(`  ${cond ? "✓" : "✗"} ${label}${cond ? "" : " " + extra}`);
  if (!cond) failed++;
};
const shots = [];
/** 360px screenshot + horizontal-overflow check */
async function shot(p, name) {
  await p.settle(500);
  const over = await p.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1");
  const file = `${String(++n).padStart(2, "0")}-${name}.png`;
  writeFileSync(path.join(OUT, file), await p.screenshot());
  shots.push(file);
  if (over) ok(false, `no horizontal scroll in ${file}`);
}
const fillInput = async (p, label, v) => {
  await p.evaluate(`(() => { const el = document.querySelector('input[aria-label=${JSON.stringify(label)}]'); el.focus(); el.select(); })()`);
  await p.send("Input.insertText", { text: String(v) });
  await sleep(150);
};
/** fixed bottom bars can sit under the bottom nav in emulation: click the button through the DOM */
const jsClick = (p, text) => p.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((b) => (b.innerText || '').trim().startsWith(${JSON.stringify(text)}) && !b.disabled); if (!b) return false; b.click(); return true; })()`);
/** poll until fn() is truthy (up to ~12 s) */
const until = async (fn) => { for (let i = 0; i < 40; i++) { if (await fn()) return true; await sleep(300); } return false; };
const setSelect = (p, label, text) =>
  p.evaluate(`(() => {
    const s = document.querySelector('select[aria-label=${JSON.stringify(label)}]'); if (!s) return 'no select';
    const o = [...s.options].find((o) => o.textContent.includes(${JSON.stringify(text)})); if (!o) return 'no option';
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value);
    s.dispatchEvent(new Event('change', { bubbles: true })); return 'ok';
  })()`);
async function addItem(p, name, qty) {
  await fillInput(p, "بحث في المواد", name);
  await sleep(500);
  await p.clickExpr(`[...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('إضافة ') && (b.getAttribute('aria-label') || '').includes(${JSON.stringify(name)}))`);
  await sleep(300);
  if (qty) await fillInput(p, `كمية ${name}`, qty);
}
async function pickPerson(p, name, label = "اختر الشخص") {
  if (process.env.DBG) writeFileSync("scripts/shots/dbg.png", await p.screenshot());
  await p.click(label, "button");
  await fillInput(p, "بحث عن شخص", name);
  await sleep(300);
  await p.click(name, "[role=dialog] button");
  await sleep(300);
}
const stock = async (holder, item) => ((await service.from("v_stock").select("qty").eq("holder_id", holder).eq("item_id", item)).data ?? []).reduce((s, r) => s + Number(r.qty), 0);
const holderOf = async (kind, col, ref) => (await service.from("holders").select("id").eq("kind", kind).eq(col, ref).is("project_id", null).maybeSingle()).data?.id ?? null;

if (!existsSync(FILE)) {
  console.error("data/custody_sample.xlsx is missing (it is not in git).");
  process.exit(1);
}
for (const w of ((await service.from("warehouses").select("id").like("name", "فحص V3%")).data ?? []).map((x) => x.id)) {
  await service.from("warehouse_keepers").delete().eq("warehouse_id", w);
  await service.from("holders").delete().eq("warehouse_id", w);
  await service.from("warehouses").delete().eq("id", w);
}
execFileSync(process.execPath, ["scripts/reset-custody.mjs", "--yes"], { stdio: "ignore" });

const users = Object.fromEntries(((await service.from("users").select("id, username")).data ?? []).map((u) => [u.username, u.id]));
const wh = (await service.from("warehouses").select("id").eq("name", "المستودع الرئيسي").single()).data.id;
const unit = (await service.from("units").select("id").eq("name", "حبة").single()).data.id;
const proj = (await service.from("projects").select("id").eq("name", "بركة 24").single()).data.id;
const CEM = "فحص V3 إسمنت";
const CEM2 = "فحص V3 دهان";
const TOOL = "فحص V3 مثقاب";
const mk = async (name, cls) => (await service.from("items").insert({ name, unit_id: unit, item_class: cls, source: "manual" }).select("id").single()).data.id;
let w2 = null;
const phone = (w = 360) => launch({ width: w, height: 800 });
const admin = await phone();
const eng = await phone();
const keeper = await phone();
const driver = await phone();
const guard = await phone();

try {
  console.log("0. Import data/custody_sample.xlsx (admin, opening screen)");
  await admin.login("admin");
  await admin.goto("/opening");
  await admin.settle(1000);
  await admin.send("DOM.enable");
  const r = await admin.send("Runtime.evaluate", { expression: "document.querySelector('input[type=file]')" });
  await admin.send("DOM.setFileInputFiles", { files: [FILE], objectId: r.result?.result?.objectId });
  ok(await admin.waitForText("ربط الأعمدة", 20000), "the file is read");
  await admin.settle(800);
  await shot(admin, "admin-import-preview");
  const pick = async (trigger, option) => {
    await admin.clickExpr(`document.querySelector('[aria-label=${JSON.stringify(trigger)}]')`);
    await sleep(300);
    await admin.click(option, "[role=option]");
    await sleep(300);
  };
  await pick("الوحدة عدد", "ربطها بـ حبة");
  await pick("الوحدة وحدة", 'وحدة جديدة "وحدة"');
  await admin.click("تخطّي الصفوف", "label");
  await sleep(300);
  await admin.click("تأكيد الاستيراد");
  ok(await admin.waitForText("تم استيراد الرصيد الافتتاحي", 30000), "the opening balance is imported");
  await shot(admin, "admin-import-done");
  const imported = (await service.from("v_stock").select("*", { count: "exact", head: true })).count;
  ok(imported > 100, `imported ledger rows (${imported})`);
  // the scenario runs on its own items so it never depends on the file's names
  execFileSync(process.execPath, ["scripts/reset-custody.mjs", "--yes"], { stdio: "ignore" });

  const cem = await mk(CEM, "consumable");
  const cem2 = await mk(CEM2, "consumable");
  const tool = await mk(TOOL, "tool");
  const keeperDb = await as("keeper");
  const rg = await keeperDb.rpc("receive_goods", { p_warehouse: wh, p_party: null, p_lines: [{ item_id: cem, qty: 40, condition: "new" }, { item_id: cem2, qty: 40, condition: "new" }, { item_id: tool, qty: 5, condition: "new" }] });
  ok(!rg.error, "the keeper receives goods into the main warehouse", rg.error?.message);
  const whH = await holderOf("warehouse", "warehouse_id", wh);

  console.log("1. Engineer requests items (project → floor)");
  await eng.login("engineer");
  await eng.goto("/requests");
  await shot(eng, "engineer-requests");
  await eng.click("طلب مواد جديد", "button");
  await sleep(600);
  await setSelect(eng, "المشروع", "بركة 24");
  await sleep(400);
  await eng.evaluate(`(() => { const s = document.querySelector('select[aria-label="الطابق"]'); const o = [...s.options].find((o) => o.value); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(300);
  await addItem(eng, CEM, "10");
  await addItem(eng, CEM2, "6");
  await shot(eng, "engineer-request-form");
  await eng.click("إرسال الطلب", "button");
  await eng.waitForUrl((u) => u.startsWith("/requests/"), 15000);
  await sleep(800);
  ok((await service.from("material_requests").select("id").eq("project_id", proj).order("created_at", { ascending: false }).limit(1)).data?.length === 1, "the request is saved");
  const req = (await service.from("material_requests").select("id, status, scope").eq("project_id", proj).order("created_at", { ascending: false }).limit(1).single()).data;
  ok(req.status === "approved", "approved at once (approval is off by default)", req.status);
  await shot(eng, "engineer-request-sent");

  console.log("2. Keeper edits the request and delivers to a driver");
  await keeper.login("keeper");
  await keeper.goto(`/requests/${req.id}`);
  await shot(keeper, "keeper-request");
  await keeper.click("تسليم الطلب");
  await keeper.waitForUrl((u) => u.includes("/warehouse/issue"), 10000);
  await keeper.settle(1000);
  ok(await keeper.evaluate(`!!document.querySelector('[data-testid="request-banner"]')`), "the delivery screen shows the request banner");
  await shot(keeper, "keeper-delivery-step1-prefilled");
  await fillInput(keeper, `كمية ${CEM}`, "8");
  await jsClick(keeper, "التالي");
  await sleep(700);
  await pickPerson(keeper, "أحمد");
  await shot(keeper, "keeper-delivery-step2-person");
  await jsClick(keeper, "التالي");
  await sleep(700);
  await shot(keeper, "keeper-delivery-step3-summary");
  await jsClick(keeper, "تأكيد التسليم");
  ok(await keeper.waitForText("تم التسليم"), "delivery sent (بالطريق)");
  await shot(keeper, "keeper-delivery-done");
  const t1 = (await service.from("transfers").select("id, status, material_request_id").eq("type", "issue").order("created_at", { ascending: false }).limit(1).single()).data;
  ok(t1.status === "pending" && t1.material_request_id === req.id, "the transfer is بالطريق and linked to the request");
  ok((await service.from("material_requests").select("status").eq("id", req.id).single()).data.status === "issued", "the request is marked issued");

  console.log("3. Driver «استلام الكل»");
  await driver.login("driver");
  await driver.goto("/home");
  await shot(driver, "driver-home");
  await driver.goto(`/transfers/${t1.id}`);
  await shot(driver, "driver-receipt");
  await driver.click("استلام الكل", "button");
  ok(await driver.waitForText("تم الاستلام"), "the driver confirms everything in one tap");
  await shot(driver, "driver-received");
  const drvH = await holderOf("user", "user_id", users.driver);
  ok((await stock(drvH, cem)) === 8 && (await stock(whH, cem)) === 32, "balances: driver 8, warehouse 32");

  console.log("4. Driver delivers to the engineer");
  const drvDb = await as("driver");
  const ho = await drvDb.rpc("create_transfer", { p_type: "handover", p_from: drvH, p_to_kind: "user", p_to_ref: users.engineer, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: cem, qty: 8, condition: "new" }], p_notes: null });
  ok(!ho.error, "the driver delivers 8 to the engineer", ho.error?.message);
  await eng.goto("/notifications");
  await shot(eng, "engineer-notifications");

  console.log("5. Engineer «تعديل»: one item short");
  await eng.goto(`/transfers/${ho.data.id}`);
  await shot(eng, "engineer-receipt");
  await eng.click("تعديل", "button");
  await fillInput(eng, `الكمية المستلمة من ${CEM}`, "7");
  await shot(eng, "engineer-edit-one-short");
  await eng.click("تأكيد الاستلام", "button");
  ok(await eng.waitForText("تم الاستلام ناقصاً"), "received short");
  await shot(eng, "engineer-received-short");

  console.log("6. The shortage stays on the driver; the admin gets the alert");
  ok((await stock(drvH, cem)) === 1, "the 1 short is still on the driver");
  const engH = await holderOf("user", "user_id", users.engineer);
  ok((await stock(engH, cem)) === 7, "the engineer holds 7");
  const inc = (await service.from("incidents").select("id, status, qty").eq("transfer_id", ho.data.id).eq("kind", "shortage")).data ?? [];
  ok(inc.length === 1 && Number(inc[0].qty) === 1 && inc[0].status !== "closed", "one open shortage incident for 1");
  await admin.goto("/notifications");
  ok((await admin.text()).includes("نقص"), "the admin has the shortage alert");
  await shot(admin, "admin-alert");
  await admin.goto("/dashboard");
  await shot(admin, "admin-dashboard-default");

  console.log("7. Admin closes one «انوجدت» and one «فقدان على فلان»");
  // a second shortage: the driver gives 4 more, the engineer takes 3
  const k2 = await keeperDb.rpc("create_transfer", { p_type: "issue", p_from: whH, p_to_kind: "user", p_to_ref: users.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: cem2, qty: 4, condition: "new" }], p_notes: null });
  await drvDb.rpc("respond_transfer", { p_id: k2.data.id, p_decision: "full", p_lines: [], p_note: null });
  const ho2 = await drvDb.rpc("create_transfer", { p_type: "handover", p_from: drvH, p_to_kind: "user", p_to_ref: users.engineer, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: cem2, qty: 4, condition: "new" }], p_notes: null });
  const engDb = await as("engineer");
  const line2 = (await service.from("transfer_lines").select("id").eq("transfer_id", ho2.data.id).single()).data.id;
  await engDb.rpc("respond_transfer", { p_id: ho2.data.id, p_decision: "partial", p_lines: [{ line_id: line2, qty_received: 3 }], p_note: null });
  await admin.goto("/shortages");
  await shot(admin, "admin-shortages");
  const cemIncident = inc[0].id;
  const cem2Incident = (await service.from("incidents").select("id").eq("transfer_id", ho2.data.id).eq("kind", "shortage").single()).data.id;
  // the newest shortage (دهان) is on top
  await admin.click("انوجدت", "button");
  await until(async () => (await service.from("incidents").select("status").eq("id", cem2Incident).single()).data.status === "closed");
  await sleep(500);
  ok((await service.from("incidents").select("status").eq("id", cem2Incident).single()).data.status === "closed", "the first shortage is closed as found");
  ok((await stock(engH, cem2)) === 4 && (await stock(drvH, cem2)) === 6, "found: the missing 1 reached the engineer (4); the driver keeps the 6 from the first delivery", `eng ${await stock(engH, cem2)} drv ${await stock(drvH, cem2)} cem eng ${await stock(engH, cem)} drv ${await stock(drvH, cem)} | ${JSON.stringify((await service.from("incidents").select("status, resolution, transfer_id").eq("kind","shortage")).data)}`);
  await admin.goto("/shortages");
  await admin.click("فقدان على…", "button");
  await sleep(500);
  await shot(admin, "admin-loss-dialog");
  // the sender (أحمد) is already chosen by default
  await admin.click("تأكيد الفقدان", "button");
  await until(async () => (await service.from("incidents").select("status").eq("id", cemIncident).single()).data.status === "closed");
  const inc2 = (await service.from("incidents").select("id, status, loss_user_id").eq("id", cemIncident).single()).data;
  ok(inc2.status === "closed" && inc2.loss_user_id === users.driver, "the second shortage is closed as a loss on the chosen person");
  ok((await stock(drvH, cem)) === 0 && (await stock(engH, cem)) === 7, "loss: the missing 1 left the driver, the engineer keeps 7");
  await admin.goto("/shortages");
  await shot(admin, "admin-shortages-closed");

  console.log("8. A tool is reported damaged with a photo");
  const t3 = await keeperDb.rpc("create_transfer", { p_type: "issue", p_from: whH, p_to_kind: "user", p_to_ref: users.engineer, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: tool, qty: 1, condition: "new" }], p_notes: null });
  await eng.goto(`/transfers/${t3.data.id}`);
  await shot(eng, "engineer-tool-receipt");
  await eng.click("بلّغ عن تلف", "button");
  await sleep(500);
  await eng.click("مكسورة", "[role=radio]");
  await eng.send("DOM.enable");
  const fr = await eng.send("Runtime.evaluate", { expression: "document.querySelector('input[aria-label=\"صورة التلف\"]')" });
  await eng.send("DOM.setFileInputFiles", { files: [PHOTO], objectId: fr.result?.result?.objectId });
  await sleep(800);
  await shot(eng, "engineer-damage-dialog");
  await eng.click("إرسال البلاغ", "button");
  await until(async () => ((await service.from("incidents").select("id").neq("kind", "shortage")).data ?? []).length > 0);
  const dmg = (await service.from("incidents").select("id, kind").neq("kind", "shortage").order("created_at", { ascending: false }).limit(1)).data ?? [];
  ok(dmg.length === 1, "a damage report is filed");
  await eng.click("استلام الكل", "button");
  await shot(eng, "engineer-tool-received");

  console.log("9. Return of custody from a person to the main warehouse");
  await keeper.goto("/warehouse/returns");
  await shot(keeper, "keeper-takeback-start");
  await pickPerson(keeper, "هاني", "من أي شخص؟");
  await until(() => keeper.evaluate(`[...document.querySelectorAll('button')].some((b) => (b.innerText || '').includes('أعاد الكل'))`));
  await keeper.click("أعاد الكل", "button");
  await shot(keeper, "keeper-takeback-picked");
  const whBefore = await stock(whH, cem);
  await keeper.click("استلمت", "button");
  ok(await keeper.waitForText("تم الاستلام"), "the keeper takes goods back from the engineer");
  await shot(keeper, "keeper-takeback-done");
  ok((await stock(whH, cem)) > whBefore, "the warehouse balance went up");

  console.log("10. A project warehouse with its own keeper");
  const ins = await service.from("warehouses").insert({ name: "فحص V3 مستودع مشروع", location: "الموقع", kind: "project", project_id: proj }).select("id").single();
  w2 = ins.data?.id;
  ok(!!w2, "project warehouse created", ins.error?.message);
  await service.from("warehouse_keepers").insert({ warehouse_id: w2, user_id: users.guard2 });
  // a guard role has no warehouse screens: the admin gives this keeper the warehouse screens (a per-user override, removed at the end)
  for (const k of ["warehouse.board", "warehouse.issue", "warehouse.returns", "warehouse.stock"]) await service.from("user_screens").upsert({ user_id: users.guard2, screen_key: k, visible: true, placement: "main" }, { onConflict: "user_id,screen_key" });
  await guard.login("guard2");
  await guard.goto("/warehouse");
  await shot(guard, "project-keeper-home");
  ok((await guard.text()).includes("فحص V3 مستودع مشروع"), "the project keeper sees their own warehouse name");
  await admin.goto("/settings?tab=warehouses");
  await shot(admin, "admin-warehouses-settings");

  console.log("11. One transfer cancelled in transit, one confirmed transfer reversed");
  const c1 = await keeperDb.rpc("create_transfer", { p_type: "issue", p_from: whH, p_to_kind: "user", p_to_ref: users.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: cem, qty: 2, condition: "new" }], p_notes: null });
  await keeper.goto(`/transfers/${c1.data.id}`);
  await shot(keeper, "keeper-transit-with-cancel");
  await keeper.click("إلغاء التسليم", "button");
  await sleep(400);
  await keeper.click("إلغاء التسليم", "[role=dialog] button");
  await sleep(1200);
  ok((await service.from("transfers").select("status").eq("id", c1.data.id).single()).data.status === "cancelled", "the transfer in transit is cancelled");
  await keeper.goto(`/transfers/${c1.data.id}`);
  await shot(keeper, "keeper-cancelled");
  const c2 = await keeperDb.rpc("create_transfer", { p_type: "issue", p_from: whH, p_to_kind: "user", p_to_ref: users.driver, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: cem2, qty: 3, condition: "new" }], p_notes: null });
  await drvDb.rpc("respond_transfer", { p_id: c2.data.id, p_decision: "full", p_lines: [], p_note: null });
  const before = await stock(whH, cem2);
  await keeper.goto(`/transfers/${c2.data.id}`);
  await shot(keeper, "keeper-confirmed-with-reverse");
  await keeper.click("عكس العملية", "button");
  await sleep(400);
  await keeper.evaluate(`(() => { const t = document.querySelector('[role=dialog] textarea'); if (t) { t.focus(); } })()`);
  await keeper.send("Input.insertText", { text: "أُرسلت للشخص الخطأ" });
  await sleep(200);
  await keeper.click("عكس العملية", "[role=dialog] button");
  await sleep(1500);
  ok((await stock(whH, cem2)) === before + 3, "the confirmed transfer is reversed (3 back in the warehouse)");
  await keeper.goto(`/transfers/${c2.data.id}`);
  await shot(keeper, "keeper-reversed");
} catch (e) {
  failed++;
  console.log("  ✗ crashed:", e.message, (e.stack || "").split("\n")[1] ?? "");
} finally {
  await service.from("user_screens").delete().eq("user_id", users.guard2).like("screen_key", "warehouse.%");
  for (const p of [admin, eng, keeper, driver, guard]) p.close();
  try {
    if (w2) {
      await service.from("warehouse_keepers").delete().eq("warehouse_id", w2);
      await service.from("holders").delete().eq("warehouse_id", w2).then(() => {}, () => {});
    }
  } catch {}
}
// the reset removes every transfer, so the test warehouse and items can be deleted afterwards
await cleanupDb({ emptyLedger: true });
// the reset recreates a holder for every warehouse: remove the test warehouse's holder first, then the warehouse (also a leftover from a crashed run)
for (const w of ((await service.from("warehouses").select("id").like("name", "فحص V3%")).data ?? []).map((x) => x.id)) {
  await service.from("warehouse_keepers").delete().eq("warehouse_id", w);
  await service.from("holders").delete().eq("warehouse_id", w);
  await service.from("warehouses").delete().eq("id", w);
}
await service.from("items").delete().like("name", "فحص V3%");
console.log(`\n${shots.length} screenshots in ${OUT}/`);
console.log(failed ? `\n${failed} e2e check(s) FAILED` : "\nAll V3 Round 1 e2e checks passed ✓");
process.exit(failed ? 1 : 0);
