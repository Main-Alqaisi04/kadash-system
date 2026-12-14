// Click-through test of the Phase 3 flows in a real (headless) browser: receive → issue → partial receipt (shortage) →
// handover chain → confirm → consume → finish → return surplus → admin correction → receipt PDF → dashboard.
// Needs the app on BASE_URL and `npm run seed`. Uses its own "فحص E2E" items and removes only what it created,
// so imported custody data is never touched.
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const NAME = "فحص E2E إسمنت";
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
  await keeper.fill("الكمية", "10");
  await keeper.click("استلمت البضاعة", "button");
  ok(await keeper.waitForText("تم استلام البضاعة"), "receive toast");
  const whHolder = await holderOf("warehouse", "warehouse_id", wh);
  ok((await stock(whHolder)) === 10, "warehouse balance = 10");

  console.log("2. Keeper issues 6 to the driver");
  await keeper.goto("/warehouse/issue");
  await choose(keeper, "المستلم", "أحمد");
  await choose(keeper, "المادة", NAME);
  await keeper.fill("الكمية", "6");
  await keeper.click("سلّمت", "button");
  ok(await keeper.waitForText("تم الإرسال"), "issue toast (pending)");
  ok((await stock(whHolder)) === 10, "balance unchanged until the driver confirms");

  console.log("3. Driver confirms partially (4 of 6)");
  await driver.login("driver");
  await driver.goto("/home");
  ok((await driver.text()).includes("سليم") && (await driver.text()).includes(NAME), "driver sees the receive card with three choices");
  await driver.click("فيه ملاحظة / نقص", "button");
  await driver.fill(`الكمية المستلمة من ${NAME}`, "4");
  await driver.fill("ملاحظة", "ناقصة كرتونتين");
  await driver.click("تأكيد الاستلام الجزئي", "button");
  ok(await driver.waitForText("تم تسجيل الاستلام الجزئي"), "partial toast");
  const driverHolder = await holderOf("user", "user_id", users.driver);
  const loss = (await service.from("holders").select("id").eq("kind", "loss").maybeSingle()).data?.id;
  ok((await stock(whHolder)) === 4 && (await stock(driverHolder)) === 4, "balances: warehouse 4, driver 4");
  ok((await stock(loss)) === 2, "shortage 2 parked in فاقد قيد التحقيق");

  console.log("4. Manager sees the shortage task");
  await mgr.login("mgr.warehouse");
  await mgr.goto("/home");
  ok((await mgr.text()).includes("استلام جزئي") && (await mgr.text()).includes("تم الاطلاع"), "manager has an incident card");
  await mgr.click("تم الاطلاع", "button");
  ok(await mgr.waitForText("تم الاطلاع."), "acknowledged");

  console.log("5. Driver hands over 3 to the engineer");
  await driver.goto("/home");
  ok((await driver.text()).includes("عهدة مفتوحة"), "driver has an open-custody task");
  await driver.click("سلّمت لفلان", "button");
  await choose(driver, "المستلم", "هاني");
  await choose(driver, "المادة", NAME);
  await driver.fill("الكمية", "3");
  await driver.click("تسليم وتأكيد الإرسال", "button");
  ok(await driver.waitForText("تم الإرسال"), "handover toast");
  await driver.goto("/home");
  ok((await driver.text()).includes("بانتظار تأكيد"), "the driver's task waits for the engineer");

  console.log("6. Engineer confirms in one tap, receipt prints");
  await eng.login("engineer");
  await eng.goto("/home");
  await eng.click("سليم", "button");
  ok(await eng.waitForText("تم تأكيد الاستلام"), "confirmed in one tap");
  await driver.goto("/home");
  ok(!(await driver.text()).includes("بانتظار تأكيد"), "the driver's waiting task closed");
  const ho = (await service.from("transfers").select("id").eq("type", "handover").order("created_at", { ascending: false }).limit(1).single()).data.id;
  const pdf = await eng.evaluate(`fetch('/api/pdf/custody?transfer=${ho}').then(async (r) => [r.status, r.headers.get('content-type'), (await r.arrayBuffer()).byteLength])`);
  ok(pdf[0] === 200 && pdf[1] === "application/pdf" && pdf[2] > 2000, "receipt PDF for the handover", JSON.stringify(pdf));
  const strangerPdf = await driver.evaluate(`fetch('/api/pdf/custody?transfer=${ho}').then((r) => r.status)`);
  ok(strangerPdf === 200, "the giver can print it too");

  console.log("7. Engineer consumes and finishes the operation");
  await eng.goto("/custody");
  await eng.click("استهلكت", "button");
  await choose(eng, "المادة", NAME);
  await eng.fill("الكمية", "3");
  await eng.click("سجّلت الاستهلاك", "button");
  ok(await eng.waitForText("تم تسجيل الاستهلاك"), "consumption toast");
  await eng.goto("/home");
  await eng.click("إنهاء العملية", "button");
  await eng.click("إنهاء العملية", "[role=dialog] button");
  ok(await eng.waitForText("تم إنهاء العملية"), "operation finished");

  console.log("8. Driver returns the surplus, keeper confirms");
  await driver.goto("/custody");
  await driver.click("إرجاع فائض", "button");
  await choose(driver, "المستلم", "المستودع الرئيسي");
  await choose(driver, "المادة", NAME);
  await driver.fill("الكمية", "1");
  await driver.click("أرجعت", "button");
  ok(await driver.waitForText("تم الإرسال"), "return toast");
  await keeper.goto("/warehouse/returns");
  ok((await keeper.text()).includes("بانتظار استلامك") && (await keeper.text()).includes(NAME), "the return shows on استلام فائض");
  await keeper.goto("/home");
  await keeper.click("سليم", "button");
  ok(await keeper.waitForText("تم تأكيد الاستلام"), "keeper confirms the return");
  await sleep(800);
  const wb = await stock(whHolder);
  ok(wb === 5, "warehouse back to 5", `(got ${wb})`);
  await driver.goto("/home");
  await driver.click("إنهاء العملية", "button");
  await driver.click("إنهاء العملية", "[role=dialog] button");
  ok(await driver.waitForText("تم إنهاء العملية"), "driver finishes");

  console.log("9. Admin correction and dashboard");
  await admin.login("admin");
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

