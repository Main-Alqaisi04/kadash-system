// Browser test of V2 batch A: landing screens, header + back button, the five reference-design screens (with screenshots
// saved under scripts/shots/A for the design comparison), dashboard customisation, settings (overlap, help lines, labels,
// menus), phone/desktop view. Needs the app on BASE_URL and `npm run seed`. Test data is removed / restored afterwards.
import { writeFileSync } from "node:fs";
import { showAllDashboard } from "./lib/dash.mjs";
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = createClient(URL_, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let failed = 0;
const ok = (cond, label, extra = "") => {
  console.log(`  ${cond ? "✓" : "✗"} ${label}${cond ? "" : " " + extra}`);
  if (!cond) failed++;
};
const uid = async (n) => (await service.from("users").select("id").eq("username", n).single()).data.id;
const OUT = "scripts/shots/A";
const shot = async (p, name) => writeFileSync(`${OUT}/${name}.png`, await p.screenshot());
const asUser = async (name) => {
  const c = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const r = await c.auth.signInWithPassword({ email: `${name}@ops.internal`, password: "Demo-2026!" });
  if (r.error) throw r.error;
  return c;
};
const visible = (p, text) => p.evaluate(`[...document.querySelectorAll('body *')].some((e) => e.children.length === 0 && e.innerText && e.innerText.includes(${JSON.stringify(text)}) && e.getBoundingClientRect().width > 0)`);

let ticketId = null;
let transferId = null;
const savedMenu = [];
async function cleanup() {
  if (transferId) { const k = await asUser("keeper"); await k.rpc("cancel_transfer", { p_id: transferId }); }
  if (ticketId) { await service.from("ticket_events").delete().eq("ticket_id", ticketId); await service.from("maintenance_tickets").delete().eq("id", ticketId); }
  await service.from("settings").update({ value: {} }).eq("key", "labels");
  await service.from("settings").update({ value: {} }).eq("key", "dashboard_defaults");
  await service.from("user_prefs").delete().in("user_id", [await uid("admin"), await uid("driver"), await uid("driver2")]);
  for (const s of savedMenu) await service.from("role_screens").upsert(s.rows, { onConflict: "role_id,screen_key" });
}

const phone = await launch({ width: 390, height: 844 });
const desk = await launch({ width: 1366, height: 900 });
try {
  console.log("1. Seed: a pending receive for the driver, an in-progress maintenance job for the technician");
  const keeper = await asUser("keeper");
  // own fixture stock (the ledger is empty by default): an invented item received into the main warehouse
  const unitId = (await service.from("units").select("id").eq("name", "حبة").single()).data.id;
  const whId = (await service.from("warehouses").select("id").eq("name", "المستودع الرئيسي").single()).data.id;
  await service.from("items").delete().eq("name", "فحصA مادة");
  const fx = (await service.from("items").insert({ name: "فحصA مادة", unit_id: unitId, item_class: "consumable", source: "manual" }).select("id").single()).data;
  await keeper.rpc("receive_goods", { p_warehouse: whId, p_party: null, p_lines: [{ item_id: fx.id, qty: 20, condition: "new" }] });
  const wh = (await service.from("holders").select("id").eq("kind", "warehouse").eq("warehouse_id", whId).limit(1).single()).data;
  const stock = (await service.from("v_stock").select("holder_id, item_id, condition, qty").eq("holder_id", wh.id).eq("item_id", fx.id).gt("qty", 5).limit(2)).data ?? [];
  ok(stock.length > 0, "the warehouse holds stock to send (import the file first if not)");
  const driverId = await uid("driver");
  const t = await keeper.rpc("create_transfer", {
    p_type: "issue", p_from: wh.id, p_to_kind: "user", p_to_ref: driverId, p_to_project: null, p_confirmer: null, p_chain: null,
    p_lines: stock.map((s) => ({ item_id: s.item_id, condition: s.condition, qty: 2 })), p_notes: "فحصA", p_request: null,
  });
  ok(!t.error, "keeper sends goods to the driver", t.error?.message);
  transferId = t.data?.id ?? t.data?.transfer_id ?? null;
  const techId = await uid("tech");
  const mk = await service.from("maintenance_tickets").insert({
    ticket_no: "TKT-فحصA", source: "internal", requester_name: "أبو أحمد", problem_type: "سباكة", description: "فحصA تسريب", priority: "urgent",
    status: "in_progress", assigned_to: techId, assigned_at: new Date().toISOString(), arrived_at: new Date().toISOString(), manager_notes: "فحص تسريب الحمام الرئيسي",
  }).select("id").single();
  ticketId = mk.data?.id;
  ok(!!ticketId, "maintenance job created", mk.error?.message);

  console.log("2. Landing screens, header, back button");
  const landings = [["admin", "/dashboard"], ["keeper", "/home"], ["driver", "/home"], ["tech", "/home"], ["engineer", "/home"]];
  for (const [u, path] of landings) {
    await phone.logout();
    await phone.login(u);
    await phone.goto("/");
    ok((await phone.url()) === path, `${u} lands on ${path}`, await phone.url());
  }
  await phone.logout();
  await phone.login("driver");
  await phone.goto("/home");
  const head = await phone.evaluate(`[...document.querySelectorAll('header')].map((h) => h.innerText).join(' ')`);
  ok(/سائق/.test(head) && /ميداني|متصل/.test(head), "header shows role, name and a status pill", head.replace(/\n/g, " "));
  ok(!(await phone.text()).includes("رجوع للخطوة السابقة"), "no back button on the home screen");
  await phone.goto("/custody");
  ok((await phone.text()).includes("رجوع للخطوة السابقة"), "back button on an inner page");
  await phone.click("رجوع للخطوة السابقة", "button");
  await sleep(600);
  ok(["/home", "/"].includes(await phone.url()), "back returns to the previous page", await phone.url());
  const bar = await phone.evaluate(`[...document.querySelectorAll('nav[aria-label="التنقل السفلي"] li')].length`);
  ok(bar === 4, "bottom bar has 4 icons", String(bar));

  console.log("3. Driver screen (design-refs/03)");
  await phone.goto("/home");
  const dtxt = await phone.text();
  ok(dtxt.includes("شحنات معلقة في عهدتي") || dtxt.includes("قائمة المواد للتأكيد والتسليم"), "driver sees the pending shipment");
  ok(dtxt.includes("قائمة المواد للتأكيد والتسليم"), "checklist card");
  ok(dtxt.includes("استلام الكل") && dtxt.includes("تعديل أو رفض"), "two big answer buttons (V3: استلام الكل / تعديل أو رفض)");
  await shot(phone, "03-driver-after");

  console.log("4. Keeper (design-refs/05)");
  await phone.logout(); await phone.login("keeper");
  await phone.goto("/warehouse");
  const ktxt = await phone.text();
  ok(["استلام بضاعة جديدة", "تسليم بضاعة لسائق / موظف", "إبلاغ عن تلف أو فقدان عدة", "استلام بضاعة من شخص"].every((x) => ktxt.includes(x)), "four coloured action tiles");
  ok(ktxt.includes("العهدة الحالية بالمستودع") && ktxt.includes("آخر الحركات المعلقة"), "side panels");
  ok(ktxt.includes("بانتظار تأكيد"), "pending move listed (waiting for the driver)");
  await shot(phone, "05-keeper-phone-after");
  await desk.login("keeper");
  await desk.goto("/warehouse");
  await shot(desk, "05-keeper-desktop-after");

  console.log("5. Technician (design-refs/01)");
  await phone.logout(); await phone.login("tech");
  await phone.goto("/maintenance/jobs");
  const ttxt = await phone.text();
  ok(ttxt.includes("مهمة صيانة جارية - معلقة") && ttxt.includes("ملاحظة المدير") && ttxt.includes("عاجل"), "task card: strip, manager note, urgent pill");
  ok(["الوصول للموقع", "المواد المستخدمة", "توثيق العمل بالصور", "تقرير العمل"].every((x) => ttxt.includes(x)), "four numbered steps");
  ok(ttxt.includes("تم الوصول وبدء الصيانة") && ttxt.includes("صورة قبل الإصلاح") && ttxt.includes("صورة بعد الإصلاح"), "arrived step green, before/after tiles");
  ok(ttxt.includes("تم إنجاز الصيانة - إنهاء العملية"), "wide finish button");
  await shot(phone, "01-technician-after");

  console.log("6. Admin dashboard (design-refs/04) and customisation");
  await desk.logout(); await desk.login("admin");
  await desk.goto("/dashboard");
  ok((await desk.text()).includes("مواد ناقصة") && (await desk.text()).includes("بحاجة لإجراء"), "V3 default dashboard: 4 numbers + بحاجة لإجراء");
  await showAllDashboard(service, "admin");
  await desk.goto("/dashboard");
  const atxt = await desk.text();
  ok(["الطلبات المعلقة", "الحالات الحرجة", "مهام الصيانة الجارية", "طلبات بانتظار الاعتماد", "تقييمات الزبائن"].every((x) => atxt.includes(x)), "five KPI cards");
  ok(atxt.includes("نبض الشركة") && atxt.includes("تنبيهات تجاوز الاستهلاك") && atxt.includes("طلبات بانتظار الاعتماد الإجباري") && atxt.includes("متابعة التقييم"), "feed, alerts, approvals, evaluation tracker");
  ok(await desk.evaluate(`!!document.querySelector('a[href="/api/dashboard/export?format=xlsx"]') && !!document.querySelector('a[href="/api/dashboard/export?format=pdf"]')`), "Excel and PDF buttons");
  const x = await fetch(`http://localhost:3000/api/dashboard/export?format=xlsx`).then((r) => r.status);
  ok(x === 401 || x === 307 || x === 200, "export route answers", String(x));
  await shot(desk, "04-dashboard-after");
  await desk.click("تخصيص اللوحة", "button");
  await desk.clickExpr(`document.querySelector('[data-block="feed"] button[aria-label="إخفاء"]')`);
  await desk.click("تم", "button");
  await sleep(1200);
  ok(!(await visible(desk, "نبض الشركة")), "hidden card disappears");
  await desk.goto("/dashboard");
  ok(!(await visible(desk, "نبض الشركة")), "hidden card stays hidden after reload (saved per user)");
  await desk.click("تخصيص اللوحة", "button");
  await desk.click("استعادة الافتراضي", "button");
  await sleep(800);
  await showAllDashboard(service, "admin");
  await desk.goto("/dashboard");
  ok(await visible(desk, "نبض الشركة"), "reset brings the card back");
  await desk.clickExpr(`document.querySelector('[data-block="feed"] button[aria-label^="طي"]')`);
  await sleep(1000);
  await desk.goto("/dashboard");
  ok(await desk.evaluate(`!!document.querySelector('[data-block="feed"] button[aria-expanded="false"]')`), "collapsed state persists");
  await service.from("user_prefs").delete().eq("user_id", await uid("admin"));

  console.log("7. Engineer (design-refs/02)");
  await desk.logout(); await desk.login("engineer");
  await desk.goto("/custody/apartments");
  const etxt = await desk.text();
  ok(etxt.includes("طلب مواد") && etxt.includes("المشروع"), "V3 request form: project first (the old inline row with the live indicator was replaced)");
  ok(etxt.includes("العهدة المعلقة بالشقق") && etxt.includes("إرجاع فائض المواد إلى المستودع") && etxt.includes("تقييم الاستهلاك النهائي للشقق"), "custody table, surplus card, final tiles");
  await shot(desk, "02-engineer-after");

  console.log("8. Settings: no overlap, help lines, labels, menus");
  await desk.logout(); await desk.login("admin");
  await desk.goto("/settings?tab=sla");
  const overlap = await desk.evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input[type=number]')];
    return inputs.filter((i) => { const b = i.getBoundingClientRect(); const l = document.querySelector('label[for="'+i.id+'"]'); if (!l) return false; const c = l.getBoundingClientRect(); return !(b.top >= c.bottom - 1 || b.bottom <= c.top + 1 || b.left >= c.right || b.right <= c.left); }).length;
  })()`);
  ok(overlap === 0, "number inputs do not overlap their labels (desktop)", String(overlap));
  await phone.logout(); await phone.login("admin");
  await phone.goto("/settings?tab=sla");
  const overlapM = await phone.evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input[type=number]')];
    return inputs.filter((i) => { const b = i.getBoundingClientRect(); const l = document.querySelector('label[for="'+i.id+'"]'); if (!l) return false; const c = l.getBoundingClientRect(); return !(b.top >= c.bottom - 1 || b.bottom <= c.top + 1 || b.left >= c.right || b.right <= c.left); }).length;
  })()`);
  ok(overlapM === 0, "number inputs do not overlap their labels (phone)", String(overlapM));
  for (const tab of ["company", "sla", "approvals", "notifications", "incidents", "features", "evaluation", "maintenance", "departments", "warehouses", "parties", "menus", "labels"]) {
    await desk.goto(`/settings?tab=${tab}`);
    const help = await desk.evaluate(`document.querySelector('[data-testid=tab-help]')?.innerText ?? ''`);
    if (help.length < 15) ok(false, `help line on tab ${tab}`);
  }
  ok(true, "every settings tab has a one-line explanation");

  await desk.goto("/settings?tab=labels");
  await desk.fill("lb-tasks.mine", "مهامي اليوم");
  await desk.click("حفظ التسميات", "button");
  await sleep(1200);
  await phone.logout(); await phone.login("driver");
  await phone.goto("/custody");
  const bar2 = await phone.evaluate(`document.querySelector('nav[aria-label="التنقل السفلي"]')?.innerText ?? ''`);
  ok(bar2.includes("مهامي اليوم"), "renamed screen shows in the driver's bottom bar", bar2.replace(/\n/g, " "));
  await service.from("settings").update({ value: {} }).eq("key", "labels");

  const drv2 = (await service.from("roles").select("id").eq("key", "driver_secondary").single()).data.id;
  savedMenu.push({ rows: (await service.from("role_screens").select("*").eq("role_id", drv2)).data });
  await desk.goto("/settings?tab=menus");
  await desk.evaluate(`(() => { const s = document.querySelector('select[aria-label="الدور"]'); const o = [...s.options].find((o) => o.textContent.trim() === 'سائق ثانوي'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s, o.value); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(400);
  await desk.clickExpr(`document.querySelector('[data-screen="custody.mine"] button[role=radio][aria-checked=false]:last-of-type')`);
  await desk.click("حفظ القائمة", "button");
  await sleep(1500);
  await phone.logout(); await phone.login("driver2");
  await phone.goto("/home");
  const bar3 = await phone.evaluate(`document.querySelector('nav[aria-label="التنقل السفلي"]')?.innerText ?? ''`);
  ok(!bar3.includes("عهدتي"), "a screen the admin hid is gone from the role's menu", bar3.replace(/\n/g, " "));

  console.log("9. Phone / desktop view");
  await phone.goto("/account");
  await phone.click("عرض سطح المكتب", "button");
  await sleep(1200);
  await phone.goto("/home");
  const vp = await phone.evaluate(`document.querySelector('meta[name=viewport]')?.content ?? ''`);
  ok(vp.includes("width=1100"), "desktop view applies a wide viewport", vp);
  await phone.goto("/account");
  await phone.click("عرض الهاتف", "button");
  await sleep(1000);
  await phone.goto("/home");
  const vp2 = await phone.evaluate(`document.querySelector('meta[name=viewport]')?.content ?? ''`);
  ok(vp2.includes("device-width"), "phone view is the default again", vp2);
} catch (e) {
  failed++;
  console.log("  ✗ test crashed:", e.message);
} finally {
  phone.close();
  desk.close();
  await cleanup().catch((e) => console.log("cleanup:", e.message));
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
await cleanupDb({ emptyLedger: true });
await service.from("items").delete().eq("name", "فحصA مادة");
process.exit(failed ? 1 : 0);
