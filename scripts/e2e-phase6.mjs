// Click-through test of Phases 6 + 11 in a real (headless) browser: the public portal (rating, maintenance request with a
// photo, tracking), the admin pages, assignment by the maintenance manager, the technician's steps, the per-ticket rating,
// dashboard cards, regenerating the link. Needs the app on BASE_URL and `npm run seed`.
// Creates its own test link (the real active link, if any, is switched off for the run and switched back on after).
import { createHash } from "node:crypto";
import { showAllDashboard } from "./lib/dash.mjs";
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const TOKEN = "test6e2eTOKEN" + "A".repeat(20);
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
let failed = 0;
const ok = (cond, label, extra = "") => {
  console.log(`  ${cond ? "✓" : "✗"} ${label}${cond ? "" : " " + extra}`);
  if (!cond) failed++;
};
const sub = (p) => p.clickExpr(`[...document.querySelectorAll('[role=dialog] button[type=submit]')].pop()`);

async function choose(p, label, text) {
  for (let i = 0; i < 60 && !(await p.evaluate(`[...document.querySelectorAll('select[aria-label=${JSON.stringify(label)}]')].some((s) => [...s.options].some((o) => o.textContent.includes(${JSON.stringify(text)})))`)); i++) await sleep(150);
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
  await sleep(300);
}
const attach = (p, label) =>
  p.evaluate(`(() => {
    const input = document.querySelector('input[aria-label=${JSON.stringify(label)}]');
    const bytes = Uint8Array.from(atob(${JSON.stringify(PNG)}), (c) => c.charCodeAt(0));
    const dt = new DataTransfer(); dt.items.add(new File([bytes], 'p.png', { type: 'image/png' }));
    input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);

const started = new Date().toISOString();
const previous = ((await service.from("portal_links").select("id").eq("active", true)).data ?? []).map((l) => l.id);
async function cleanup() {
  const links = ((await service.from("portal_links").select("id").gte("created_at", started)).data ?? []).map((l) => l.id);
  const z = "00000000-0000-0000-0000-000000000000";
  const tks = ((await service.from("maintenance_tickets").select("id").in("link_id", [...links, z])).data ?? []).map((t) => t.id);
  const paths = ((await service.from("ticket_photos").select("path").in("ticket_id", [...tks, z])).data ?? []).map((p) => p.path);
  if (paths.length) await service.storage.from("ticket-photos").remove(paths);
  await service.from("customer_feedback").delete().in("link_id", [...links, z]);
  await service.from("tasks").delete().in("ref_id", [...tks, z]);
  await service.from("maintenance_tickets").delete().in("id", [...tks, z]);
  await service.from("portal_submissions").delete().gte("created_at", started);
  await service.from("portal_links").delete().in("id", [...links, z]);
  if (previous.length) await service.from("portal_links").update({ active: true, revoked_at: null }).in("id", previous);
  await service.from("notifications").delete().gte("created_at", started);
}
if (previous.length) await service.from("portal_links").update({ active: false }).in("id", previous);
await service.from("portal_links").insert({ token_hash: createHash("sha256").update(TOKEN).digest("hex"), active: true });
const proj = (await service.from("projects").select("id, name").eq("name", "بركة 24").single()).data;
const techName = (await service.from("users").select("full_name").eq("username", "tech").single()).data.full_name;

const phone = await launch({ width: 390, height: 800 });
const admin = await launch({ width: 1366, height: 900 });
const mgr = await launch({ width: 1366, height: 900 });
const tech = await launch({ width: 390, height: 800 });
const BASE = `/c/${TOKEN}`;

try {
  console.log("1. Public portal home");
  await phone.goto(BASE);
  const home = await phone.text();
  ok(home.includes("تقييم الشقة") && home.includes("طلب صيانة"), "two big options, nothing else");
  await phone.goto("/c/not-a-real-link-token-xxxxxxxx");
  ok((await phone.text()).includes("الرابط غير صالح"), "an unknown link shows a neutral page");

  console.log("2. Customer sends a maintenance request with a photo");
  await phone.goto(`${BASE}/request`);
  await phone.fill("الاسم", "زبون الفحص");
  await phone.fill("رقم الهاتف", "0501234567");
  await choose(phone, "المشروع", proj.name);
  await phone.fill("رقم الشقة", "ZZ9");
  await choose(phone, "نوع العطل", "كهرباء");
  await phone.fill("وصف العطل", "لا يوجد تيار في الصالة");
  await attach(phone, "صور العطل");
  await sleep(3000);
  await phone.click("إرسال الطلب", "button");
  ok(await phone.waitForText("وصلنا طلبك", 15000), "confirmation page");
  const ticketNo = (await phone.evaluate("document.querySelector('[data-ticket-no]')?.textContent ?? ''")).trim();
  ok(/^TKT-\d{4}-\d{5}$/.test(ticketNo), `big ticket number (${ticketNo})`);
  const t = (await service.from("maintenance_tickets").select("id, match_status, status").eq("ticket_no", ticketNo).single()).data;
  ok(t.match_status === "unmatched" && t.status === "new", "unknown apartment → unmatched, status new");
  ok(((await service.from("ticket_photos").select("id").eq("ticket_id", t.id).eq("kind", "customer")).data ?? []).length === 1, "the photo is stored");

  console.log("3. Customer rates the apartment (one question per screen)");
  await phone.goto(`${BASE}/rate`);
  await phone.fill("الاسم", "زبون التقييم");
  await phone.fill("رقم الهاتف", "0507654321");
  await choose(phone, "المشروع", proj.name);
  await phone.fill("رقم الشقة", "ZZ8");
  await phone.click("التالي", "button");
  await phone.click("غير راضٍ", "button");
  await phone.click("التالي", "button");
  let q = 0;
  while (await phone.evaluate("!!document.querySelector('[data-question]')")) {
    await phone.click("ممتاز", "button");
    await phone.click("التالي", "button");
    if (++q > 10) break;
  }
  ok(q >= 3, `${q} points, one per screen`);
  await phone.fill("ملاحظات", "ملاحظة الفحص");
  await sleep(3000);
  await phone.click("إرسال التقييم", "button");
  ok(await phone.waitForText("شكراً لك", 15000), "thank-you page");

  console.log("4. Tracking by ticket number + phone");
  await phone.goto(`${BASE}/track`);
  await phone.fill("رقم التذكرة", ticketNo);
  await phone.fill("رقم الهاتف", "0509999999");
  await phone.click("بحث", "button");
  ok(await phone.waitForText("لم نجد طلباً", 10000), "wrong phone → nothing");
  await phone.fill("رقم الهاتف", "0501234567");
  await phone.click("بحث", "button");
  ok(await phone.waitForText("استُلم الطلب", 10000) && (await phone.evaluate("!!document.querySelector('[data-track-status=new]')")), "status shown: استُلم");

  console.log("5. Admin sees both and links the unmatched request");
  await admin.login("admin");
  await admin.goto("/customers/requests");
  ok((await admin.text()).includes(ticketNo) && (await admin.text()).includes("شقة غير مطابقة"), "طلبات صيانة الزبائن lists it with the unmatched badge");
  await admin.goto(`/maintenance/${t.id}`);
  await admin.click("ربط بالشقة", "button");
  await choose(admin, "الشقة", proj.name);
  await sub(admin);
  ok(await admin.waitForText("تم الربط"), "linked by hand");
  await admin.goto("/customers/ratings");
  ok((await admin.text()).includes("غير راضٍ") && (await admin.text()).includes("زبون التقييم") && (await admin.text()).includes("تصدير Excel"), "تقييمات الشقق shows the rating and the export button");

  console.log("6. Maintenance manager assigns");
  await mgr.login("mgr.maint");
  await mgr.goto("/maintenance");
  ok((await mgr.text()).includes(ticketNo), "the inbox shows the customer's ticket");
  await mgr.goto(`/maintenance/${t.id}`);
  await mgr.click("إسناد", "button");
  await choose(mgr, "الموظف", techName);
  await mgr.fill("تعليمات", "افحص القاطع الرئيسي");
  await sub(mgr);
  ok(await mgr.waitForText("تم الإسناد"), "assigned to the technician");

  console.log("7. Technician: four steps");
  await tech.login("tech");
  await tech.goto("/home");
  ok((await tech.text()).includes("فتح مهمة الصيانة"), "شاشتي shows the maintenance task");
  await tech.goto("/maintenance/jobs");
  ok((await tech.text()).includes(ticketNo) && (await tech.text()).includes("افحص القاطع الرئيسي"), "job card with the manager's instructions");
  await tech.click("وصلت وبدأت الصيانة", "button");
  ok(await tech.waitForText("بدأت الصيانة"), "step 1: arrived and started");
  for (let i = 0; i < 40 && !(await tech.evaluate("!!document.querySelector('input[aria-label=\"صور قبل\"]')")); i++) await sleep(250);
  const btnDisabled = () => tech.evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('تم إنجاز الصيانة'))?.disabled === true`);
  ok(await btnDisabled(), "تمت الصيانة is locked before the photos");
  await attach(tech, "صورة قبل الإصلاح");
  ok(await tech.waitForText("تم رفع الصور"), "step 2: before photo");
  await sleep(1200);
  await attach(tech, "صورة بعد الإصلاح");
  await sleep(2500);
  ok(await btnDisabled(), "still locked without a description");
  await tech.fill("وصف ما أُنجز", "استبدلت القاطع");
  await sleep(500);
  ok(!(await btnDisabled()), "unlocked after before + after photos and a description");
  await tech.click("تم إنجاز الصيانة - إنهاء العملية", "button");
  ok(await tech.waitForText("تمت الصيانة ✓"), "step 4: done");
  ok((await service.from("maintenance_tickets").select("status").eq("id", t.id).single()).data.status === "done", "ticket status done");

  console.log("8. Per-ticket rating link");
  await mgr.goto(`/maintenance/${t.id}`);
  const mtext = await mgr.text();
  ok(mtext.includes("نسخ رابط التقييم") && mtext.includes("إرسال عبر واتساب"), "manager gets copy + WhatsApp buttons");
  const ftoken = (await service.from("maintenance_tickets").select("feedback_token").eq("id", t.id).single()).data.feedback_token;
  await phone.goto(`/f/${ftoken}`);
  await phone.click("راضٍ", "button");
  await phone.click("التالي", "button");
  while (await phone.evaluate("!!document.querySelector('[data-question]')")) {
    await phone.click("ممتاز", "button");
    await phone.click("التالي", "button");
  }
  await sleep(3000);
  await phone.click("إرسال التقييم", "button");
  ok(await phone.waitForText("شكراً لك", 15000), "maintenance rating sent");
  await phone.goto(`/f/${ftoken}`);
  ok((await phone.text()).includes("تم تقييم هذا الطلب من قبل"), "a second rating is refused");
  await admin.goto("/customers/maintenance-ratings");
  ok((await admin.text()).includes(ticketNo), "تقييمات الصيانة lists it");

  console.log("9. Dashboard");
  await showAllDashboard(service, "admin");
  await admin.goto("/dashboard");
  const cards = await admin.evaluate("[...document.querySelectorAll('main section[aria-labelledby^=card-]')].map(s => s.innerText)");
  const card = (title) => cards.find((c) => c.includes(title)) ?? "";
  ok(!card("الصيانة").includes("قريباً") && card("الصيانة").includes("غير مسندة"), "الصيانة card is filled");
  ok(!card("الزبائن").includes("قريباً") && card("الزبائن").includes("شقة غير مطابقة"), "الزبائن card is filled");

  console.log("10. New link stops the old one");
  await admin.goto("/customers/portal");
  await admin.click("توليد رابط جديد", "button");
  await admin.clickExpr(`[...document.querySelectorAll('[role=dialog] button')].filter((b) => b.textContent.trim() === 'توليد رابط جديد').pop()`);
  ok(await admin.waitForText("تم توليد رابط جديد"), "new link generated");
  const newUrl = await admin.evaluate("document.querySelector('[data-portal-url]')?.textContent ?? ''");
  ok(newUrl.includes("/c/") && !newUrl.includes(TOKEN), "the new URL is shown once");
  await phone.goto(BASE);
  ok((await phone.text()).includes("الرابط غير صالح"), "the old link no longer works");
  await phone.goto(`${BASE}/request`);
  ok((await phone.text()).includes("الرابط غير صالح"), "…nor its forms");
  await phone.goto(new URL(newUrl).pathname);
  ok((await phone.text()).includes("طلب صيانة"), "the new link works");

  console.log("11. Phone width");
  await phone.goto(new URL(newUrl).pathname + "/request");
  ok(await phone.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "portal form: no horizontal scroll at 390px");
  await tech.goto("/maintenance/jobs");
  ok(await tech.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "job screen: no horizontal scroll at 390px");
} catch (e) {
  failed++;
  console.log("  ✗ crashed:", e.message);
} finally {
  for (const p of [phone, admin, mgr, tech]) p.close();
  await cleanup();
}

console.log(failed ? `\n${failed} e2e check(s) FAILED` : "\nAll Phase 6+11 e2e checks passed ✓");
await cleanupDb({ emptyLedger: false });
process.exit(failed ? 1 : 0);
