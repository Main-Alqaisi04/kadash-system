// Click-through test of the Phase 3 flows in a real (headless) browser: receive → issue → partial receipt (shortage) →
// handover chain → confirm → consume → finish → return surplus → admin correction → receipt PDF → dashboard.
// Needs the app on BASE_URL and `npm run seed`. Uses its own "فحص E2E" items and removes only what it created,
// so imported custody data is never touched.
import { showAllDashboard } from "./lib/dash.mjs";
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const as = async (u) => {
  const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email: `${u}@ops.internal`, password: "Demo-2026!" });
  if (error) throw new Error(`login ${u}: ${error.message}`);
  return c;
};
const NAME = "فحص E2E إسمنت";
let failed = 0;
const ok = (cond, label, extra = "") => {
  console.log(`  ${cond ? "✓" : "✗"} ${label}${cond ? "" : " " + extra}`);
  if (!cond) failed++;
};

/** V2 ItemPicker: open "بحث", type the name, press the result (it joins the basket) */
async function pickItem(p, text) {
  // V3 picker: the search box is always there; each result card has an «إضافة <name>» button
  for (let i = 0; i < 60 && !(await p.evaluate(`!!document.querySelector('input[aria-label="بحث في المواد"]')`)); i++) await sleep(150);
  await p.evaluate(`(() => {
    const inp = document.querySelector('input[aria-label="بحث في المواد"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, ${JSON.stringify(text)});
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(500);
  const done = await p.evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('إضافة ') && (b.getAttribute('aria-label') || '').includes(${JSON.stringify(text)}));
    if (!b) return 'no result'; b.click(); return 'ok';
  })()`);
  if (done !== "ok") throw new Error(`pick ${text}: ${done}`);
  await sleep(300);
}

/** V3 picker: the quantity input of the last chosen line is labelled «كمية <name>» */
async function setQty(p, v) {
  // the stepper's group div carries the same aria-label as its input, so focus the input by position
  await p.evaluate(`(() => { const l = [...document.querySelectorAll('input[aria-label^="كمية "]')]; const el = l[l.length - 1]; el.focus(); el.select(); })()`);
  await p.send("Input.insertText", { text: String(v) });
  await sleep(150);
}

/** set a native <select> by the text of its option, like a user picking it */
async function choose(p, label, text) {
  if (label === "المادة" && !(await p.evaluate(`!!document.querySelector('select[aria-label="المادة"]')`))) return pickItem(p, text);
  for (let i = 0; i < 60 && !(await p.evaluate(`!!document.querySelector('select[aria-label=${JSON.stringify(label)}]')`)); i++) await sleep(150);
  const done = await p.evaluate(`(() => {
    const sels = [...document.querySelectorAll('select[aria-label=${JSON.stringify(label)}]')];
    const s = sels[sels.length - 1]; if (!s) return 'no select';
    const o = [...s.options].find((o) => o.textContent.includes(${JSON.stringify(text)}));
    if (!o) return 'no option: ' + [...s.options].map((o) => o.textContent).join(' | ').slice(0, 200);
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value);
    s.dispatchEvent(new Event('change', { bubbles: true }));
    return 'ok';
  })()`);
  if (done !== "ok") throw new Error(`choose ${label}/${text}: ${done}`);
  await sleep(250);
}
const stock = async (holder) =>
  ((await service.from("v_stock").select("qty").eq("holder_id", holder).eq("item_id", itemId)).data ?? []).reduce((n, r) => n + Number(r.qty), 0);
const holderOf = async (kind, col, ref, project = null) => {
  let q = service.from("holders").select("id").eq("kind", kind).eq(col, ref);
  q = project ? q.eq("project_id", project) : q.is("project_id", null);
  return (await q.maybeSingle()).data?.id ?? null;
};

async function cleanup() {
  const items = ((await service.from("items").select("id").like("name", "فحص E2E%")).data ?? []).map((i) => i.id);
  if (items.length) {
    const tr = [...new Set(((await service.from("transfer_lines").select("transfer_id").in("item_id", items)).data ?? []).map((l) => l.transfer_id))];
    if (tr.length) {
      await service.from("tasks").delete().in("ref_id", tr);
      await service.from("transfer_lines").delete().in("transfer_id", tr);
      await service.from("transfers").delete().in("parent_id", tr);
      await service.from("transfers").delete().in("id", tr);
    }
    await service.from("items").delete().in("id", items);
  }
}

const users = Object.fromEntries(((await service.from("users").select("id, username")).data ?? []).map((u) => [u.username, u.id]));
const wh = (await service.from("warehouses").select("id").eq("name", "المستودع الرئيسي").single()).data.id;
const unit = (await service.from("units").select("id").eq("name", "حبة").single()).data.id;
await cleanup();
const itemId = (await service.from("items").insert({ name: NAME, unit_id: unit, item_class: "consumable", source: "manual" }).select("id").single()).data.id;
const started = new Date().toISOString();

const keeper = await launch({ width: 1366, height: 900 });
const driver = await launch({ width: 390, height: 800 });
const eng = await launch({ width: 1366, height: 900 });
const mgr = await launch({ width: 1366, height: 900 });
const admin = await launch({ width: 1366, height: 900 });

try {
  console.log("1. Keeper receives goods");
  await keeper.login("keeper");
  await keeper.goto("/warehouse/receive");
  await choose(keeper, "المادة", NAME);
  await setQty(keeper, "10");
  await keeper.click("استلمت البضاعة", "button");
  ok(await keeper.waitForText("تم استلام البضاعة"), "receive toast");
  const whHolder = await holderOf("warehouse", "warehouse_id", wh);
  ok((await stock(whHolder)) === 10, "warehouse balance = 10");

  console.log("2. Keeper issues 6 to the driver (UI: delivery screen)");
  await keeper.goto("/warehouse/issue");
  await pickItem(keeper, NAME);
  await setQty(keeper, "6");
  await keeper.click("التالي", "button");
  await keeper.click("اختر الشخص", "button");
  await keeper.fill("بحث عن شخص", "أحمد");
  await sleep(300);
  await keeper.click("أحمد", "[role=dialog] button");
  await sleep(300);
  await keeper.click("التالي", "button");
  await keeper.click("تأكيد التسليم", "button");
  ok(await keeper.waitForText("تم التسليم"), "issue success screen (pending)");
  ok((await stock(whHolder)) === 10, "balance unchanged until the driver confirms");

  console.log("3. Driver edits the receipt: 4 of 6 (V3: the shortage stays on the sender)");
  await driver.login("driver");
  await driver.goto("/home");
  ok((await driver.text()).includes(NAME) && (await driver.text()).includes("استلام الكل"), "driver sees the receipt card with استلام الكل");
  const t1 = (await service.from("transfers").select("id").eq("type", "issue").eq("status", "pending").order("created_at", { ascending: false }).limit(1).single()).data.id;
  await driver.goto(`/transfers/${t1}`);
  await driver.click("تعديل", "button");
  await driver.evaluate(`(() => { const el = document.querySelector('input[aria-label="الكمية المستلمة من ${NAME}"]'); el.focus(); el.select(); })()`);
  await driver.send("Input.insertText", { text: "4" });
  await sleep(150);
  await driver.click("تأكيد الاستلام", "button");
  ok(await driver.waitForText("تم الاستلام ناقصاً"), "partial success screen");
  const driverHolder = await holderOf("user", "user_id", users.driver);
  ok((await stock(whHolder)) === 6 && (await stock(driverHolder)) === 4, "balances: warehouse 6, driver 4");
  const lossHolder = (await service.from("holders").select("id").eq("kind", "loss").maybeSingle()).data?.id;
  ok(!lossHolder || (await stock(lossHolder)) === 0, "nothing is parked in a loss holder: the 2 short stay on the sender");
  const inc = (await service.from("incidents").select("id, status").eq("transfer_id", t1).eq("kind", "shortage")).data ?? [];
  ok(inc.length === 1 && inc[0].status !== "closed", "one open shortage incident");

  console.log("4. Admin gets the alert and closes it as found");
  await admin.login("admin");
  await admin.goto("/notifications");
  ok((await admin.text()).includes("نقص"), "admin has the shortage alert");
  await admin.goto("/shortages");
  ok((await admin.text()).includes(NAME) || (await admin.text()).includes("ناقصة"), "shortage listed");
  await admin.click("انوجدت", "button");
  ok(await admin.waitForText("انوجدت"), "closed as found");
  ok((await stock(driverHolder)) === 6, "found: the 2 reach the driver (6)");

  console.log("5. Driver hands over 3 to the engineer");
  const drvDb = await as("driver");
  const engId = users.engineer;
  const ho = await drvDb.rpc("create_transfer", { p_type: "handover", p_from: driverHolder, p_to_kind: "user", p_to_ref: engId, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: itemId, qty: 3, condition: "new" }], p_notes: null });
  ok(!ho.error, "handover created", ho.error?.message);

  console.log("6. Engineer confirms in one tap, receipt prints");
  await eng.login("engineer");
  await eng.goto(`/transfers/${ho.data.id}`);
  await eng.click("استلام الكل", "button");
  ok(await eng.waitForText("تم الاستلام"), "confirmed in one tap");
  const pdf = await eng.evaluate(`fetch('/api/pdf/custody?transfer=${ho.data.id}').then(async (r) => [r.status, r.headers.get('content-type'), (await r.arrayBuffer()).byteLength])`);
  ok(pdf[0] === 200 && pdf[1] === "application/pdf" && pdf[2] > 2000, "receipt PDF for the handover", JSON.stringify(pdf));
  const strangerPdf = await driver.evaluate(`fetch('/api/pdf/custody?transfer=${ho.data.id}').then((r) => r.status)`);
  ok(strangerPdf === 200, "the giver can print it too");

  console.log("7. Engineer consumes and finishes the operation");
  await eng.goto("/custody");
  await eng.click("استهلكت", "button");
  await choose(eng, "المادة", NAME);
  await setQty(eng, "3");
  await eng.click("سجّلت الاستهلاك", "button");
  ok(await eng.waitForText("تم تسجيل الاستهلاك"), "consumption toast");
  await eng.goto("/home");
  await eng.click("إنهاء العملية", "button");
  await eng.click("إنهاء العملية", "[role=dialog] button");
  ok(await eng.waitForText("تم إنهاء العملية"), "operation finished");

  console.log("8. Driver returns the surplus, keeper confirms");
  const ret = await drvDb.rpc("create_transfer", { p_type: "return", p_from: driverHolder, p_to_kind: "warehouse", p_to_ref: wh, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: itemId, qty: 1, condition: "new" }], p_notes: null });
  ok(!ret.error, "return created", ret.error?.message);
  await keeper.goto("/warehouse/returns");
  await keeper.goto(`/transfers/${ret.data.id}`);
  await keeper.click("استلام الكل", "button");
  ok(await keeper.waitForText("تم الاستلام"), "keeper confirms the return");
  await sleep(800);
  const wb = await stock(whHolder);
  ok(wb === 5, "warehouse back to 5 (10 − 4 − 2 found − … + 1 returned)", `(got ${wb})`);

  console.log("9. Admin correction and dashboard");
  await admin.goto("/custody/move");
  await admin.click("تصحيح رصيد", "[role=tab]");
  await choose(admin, "الجهة", "المستودع الرئيسي");
  await choose(admin, "المادة", NAME);
  await choose(admin, "الحالة", "جديد");
  await admin.fill("الفرق (±)", "-1");
  await admin.fill("السبب", "جرد");
  await admin.click("تسجيل التصحيح", "button");
  ok(await admin.waitForText("تم تسجيل حركة التصحيح"), "correction toast");
  ok((await stock(whHolder)) === 4, "warehouse 4 after the correction");
  await showAllDashboard(service, "admin");
  await admin.goto("/dashboard");
  const cards = await admin.evaluate("[...document.querySelectorAll('main section[aria-labelledby^=card-]')].map(s => s.innerText)");
  const soon = cards.filter((t) => t.includes("قريباً")).length;
  const card = (title) => cards.find((t) => t.includes(title)) ?? "";
  ok(!card("النقل والسائقين").includes("قريباً") && !card("المستودع").includes("قريباً") && !card("العهدة").includes("قريباً"), `النقل / المستودع / العهدة are filled (${soon} still coming soon)`);
  ok(/تسليم اليوم\s*\n?\s*1|1\s*\n?\s*تسليم اليوم/.test(card("المستودع")) || card("المستودع").includes("IS-"), "warehouse card shows today's issue");

  console.log("10. Phone width");
  await driver.goto("/home");
  ok(await driver.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "no horizontal scroll on /tasks at 390px");
} catch (e) {
  failed++;
  console.log("  ✗ crashed:", e.message);
} finally {
  for (const p of [keeper, driver, eng, mgr, admin]) p.close();
  await cleanup();
  await service.from("notifications").delete().gte("created_at", started);
}

console.log(failed ? `\n${failed} e2e check(s) FAILED` : "\nAll Phase 3 e2e checks passed ✓");
await cleanupDb({ emptyLedger: true });
process.exit(failed ? 1 : 0);

