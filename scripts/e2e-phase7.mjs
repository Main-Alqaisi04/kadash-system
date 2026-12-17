// Click-through test of Phase 7 in a real (headless) browser: the admin builds, approves and sends a form (with an exclusion),
// the employee and the manager go self 1 → manager 1 → self 2 → manager 2, results, Excel button, PDF, dashboard card.
// Needs the app on BASE_URL and `npm run seed`. Test data is named "فحص7" and removed afterwards.
import { showAllDashboard } from "./lib/dash.mjs";
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let failed = 0;
const ok = (cond, label, extra = "") => {
  console.log(`  ${cond ? "✓" : "✗"} ${label}${cond ? "" : " " + extra}`);
  if (!cond) failed++;
};
const sub = (p) => p.clickExpr(`[...document.querySelectorAll('[role=dialog] button[type=submit]')].pop()`);
const started = new Date().toISOString();
const z = "00000000-0000-0000-0000-000000000000";
async function cleanup() {
  const cy = ((await service.from("evaluation_cycles").select("id").like("name", "فحص7%")).data ?? []).map((c) => c.id);
  const evs = ((await service.from("evaluations").select("id").in("cycle_id", [...cy, z])).data ?? []).map((e) => e.id);
  await service.from("tasks").delete().in("ref_id", [...evs, z]);
  await service.from("evaluation_cycles").delete().in("id", [...cy, z]);
  await service.from("evaluation_templates").delete().like("name", "فحص7%");
  await service.from("notifications").delete().gte("created_at", started);
}
async function choose(p, label, text) {
  for (let i = 0; i < 40 && !(await p.evaluate(`!!document.querySelector('select[aria-label=${JSON.stringify(label)}]')`)); i++) await sleep(150);
  const r = await p.evaluate(`(() => {
    const s = [...document.querySelectorAll('select[aria-label=${JSON.stringify(label)}]')].pop();
    const o = [...s.options].find((o) => o.textContent.includes(${JSON.stringify(text)}));
    if (!o) return 'no option';
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value);
    s.dispatchEvent(new Event('change', { bubbles: true }));
    return 'ok';
  })()`);
  if (r !== "ok") throw new Error(`choose ${label}/${text}: ${r}`);
  await sleep(250);
}
const tick = (p, label) => p.clickExpr(`document.querySelector('input[aria-label=${JSON.stringify(label)}]')`);
const rate = async (p, items) => {
  for (const [label, v] of items) await p.clickExpr(`document.querySelector('[role=radiogroup][aria-label=${JSON.stringify(label)}] [data-score="${v}"]')`);
};

await cleanup();
const admin = await launch({ width: 1366, height: 900 });
const tech = await launch({ width: 390, height: 800 });
const mgr = await launch({ width: 1366, height: 900 });
try {
  console.log("1. Admin builds, approves and sends a form");
  await admin.login("admin");
  await admin.goto("/evaluations/forms");
  await admin.click("فورم جديد", "button");
  await admin.fill("اسم الفورم", "فحص7 فورم");
  await admin.fill("البند 1", "الالتزام");
  await admin.fill("وزن البند 1", "1");
  await admin.click("إضافة بند", "button");
  await admin.fill("البند 2", "الجودة");
  await admin.fill("وزن البند 2", "3");
  await choose(admin, "مرحلة البند 2", "الأولى فقط");
  await admin.click("إضافة بند", "button");
  await admin.fill("البند 3", "التطوير");
  await admin.fill("وزن البند 3", "2");
  await choose(admin, "مرحلة البند 3", "الثانية فقط");
  await sub(admin);
  ok(await admin.waitForText("تم حفظ الفورم"), "form saved as a draft");
  for (let i = 0; i < 40 && !(await admin.evaluate("!!document.querySelector('[data-template=\"فحص7 فورم\"]')")); i++) await sleep(250);
  await admin.clickExpr(`[...document.querySelectorAll('[data-template="فحص7 فورم"] button')].find((b) => b.textContent.includes('اعتماد'))`);
  await sleep(500);
  await admin.clickExpr(`[...document.querySelectorAll('[role=dialog] button')].filter((b) => b.textContent.trim() === 'اعتماد').pop()`);
  ok(await admin.waitForText("تم اعتماد الفورم"), "approved");
  for (let i = 0; i < 40 && !(await admin.evaluate("[...document.querySelectorAll('[data-template=\"فحص7 فورم\"] button')].some((b) => b.textContent.includes('إرسال'))")); i++) await sleep(250);
  await admin.clickExpr(`[...document.querySelectorAll('[data-template="فحص7 فورم"] button')].find((b) => b.textContent.includes('إرسال'))`);
  await sleep(500);
  await choose(admin, "الجمهور", "أشخاص محددون");
  for (const n of ["عمر", "أحمد", "يوسف"]) await tick(admin, `الأشخاص المحددون: ${n}`);
  await tick(admin, "استثناء أشخاص: يوسف");
  await admin.fill("اسم الدورة", "فحص7 دورة");
  await sub(admin);
  ok(await admin.waitForText("تم إرسال التقييم إلى 2 شخص"), "sent to 2 people (one excluded)");
  const cyc = (await service.from("evaluation_cycles").select("id").eq("name", "فحص7 دورة").single()).data;
  const evs = (await service.from("evaluations").select("id, employee_id, users!evaluations_employee_id_fkey(username)").eq("cycle_id", cyc.id)).data ?? [];
  const techEv = evs.find((e) => e.users.username === "tech");
  ok(evs.length === 2 && !evs.some((e) => e.users.username === "keeper"), "the excluded person has no evaluation");

  console.log("2. Employee: self 1");
  await tech.login("tech");
  await tech.goto("/home");
  ok((await tech.text()).includes("فتح التقييم"), "شاشتي shows the evaluation task");
  await tech.goto("/evaluations");
  await tech.waitForText("فحص7 دورة", 10000);
  ok((await tech.text()).includes("فحص7 دورة") && (await tech.text()).includes("بانتظارك"), "تقييمي lists it as waiting");
  await tech.goto(`/evaluations/${techEv.id}`);
  await tech.waitForText("الجودة", 10000);
  const q1 = await tech.evaluate("[...document.querySelectorAll('[data-stage-form] fieldset legend')].map(l => l.textContent)");
  ok(q1.length === 2 && q1.includes("الجودة") && !q1.includes("التطوير"), "round 1 shows only its items");
  const btn = () => tech.evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.includes('إرسال تقييمي'))?.disabled === true`);
  ok(await btn(), "send is locked until every item is rated");
  await rate(tech, [["الالتزام", 8], ["الجودة", 6]]);
  await sleep(300);
  ok(!(await btn()) && (await tech.text()).includes("6.5"), "unlocked, live weighted score 6.5");
  await tech.click("إرسال تقييمي", "button");
  ok(await tech.waitForText("تم إرسال التقييم"), "self 1 sent");

  console.log("3. Manager: stage 1");
  await mgr.login("mgr.maint");
  await mgr.goto("/evaluations/team");
  await mgr.waitForText("بانتظارك", 10000);
  ok((await mgr.text()).includes("بانتظارك"), "تقييم الفريق shows it waiting for the manager");
  await mgr.goto(`/evaluations/${techEv.id}`);
  await mgr.waitForText("الجودة", 10000);
  ok((await mgr.text()).includes("6.5"), "the manager sees the employee's self score");
  await rate(mgr, [["الالتزام", 9], ["الجودة", 9]]);
  await mgr.click("إرسال تقييم المدير", "button");
  ok(await mgr.waitForText("تم إرسال التقييم"), "manager 1 sent");

  console.log("4. Employee: stage 2 without erasing stage 1");
  await tech.goto(`/evaluations/${techEv.id}`);
  await tech.waitForText("التطوير", 10000);
  ok((await tech.text()).includes("6.5") && (await tech.text()).includes("تقييم المدير ١"), "stage 1 and the manager's rating are still visible");
  const q2 = await tech.evaluate("[...document.querySelectorAll('[data-stage-form] fieldset legend')].map(l => l.textContent)");
  ok(q2.includes("التطوير") && !q2.includes("الجودة"), "round 2 shows its own items");
  await rate(tech, [["الالتزام", 7], ["التطوير", 9]]);
  await tech.click("إرسال تقييمي", "button");
  ok(await tech.waitForText("تم إرسال التقييم"), "self 2 sent");

  console.log("5. Manager: final");
  await mgr.goto(`/evaluations/${techEv.id}`);
  await mgr.waitForText("التطوير", 10000);
  await rate(mgr, [["الالتزام", 10], ["التطوير", 10]]);
  await mgr.click("إرسال تقييم المدير", "button");
  ok(await mgr.waitForText("تم إرسال التقييم"), "manager 2 sent");
  await tech.goto(`/evaluations/${techEv.id}`);
  await tech.waitForText("النتيجة النهائية", 10000);
  const states = await tech.evaluate("[...document.querySelectorAll('[data-stage]')].map(l => l.dataset.state).join()");
  ok(states === "done,done,done,done", "four stages, all kept", states);
  ok((await tech.text()).includes("النتيجة النهائية 10 / 10") && (await tech.text()).includes("ممتاز"), "final result shown in green words");

  console.log("6. Results");
  await admin.goto("/evaluations/results");
  await admin.waitForText("فحص7 دورة", 10000);
  ok((await admin.text()).includes("فحص7 دورة"), "the cycle is listed with completion");
  await admin.goto(`/evaluations/results/${cyc.id}`);
  await admin.waitForText("تصدير PDF", 10000);
  const t = await admin.text();
  ok(t.includes("عمر") && t.includes("أحمد") && t.includes("تصدير Excel") && t.includes("تصدير PDF") && t.includes("إغلاق الدورة"), "results page: both people, export buttons, close button");
  ok(((await admin.evaluate("document.querySelectorAll('[data-person=\"عمر\"] [data-stage-cell]').length")) === 4), "four stage cells per person");
  const pdf = await admin.evaluate(`(async () => { const r = await fetch('/api/pdf/evaluation?cycle=${cyc.id}'); const b = new Uint8Array(await r.arrayBuffer()); return r.status + ':' + r.headers.get('content-type') + ':' + String.fromCharCode(...b.slice(0, 4)); })()`);
  ok(pdf === "200:application/pdf:%PDF", "PDF endpoint returns a PDF", pdf);
  const pdfEmp = await tech.evaluate(`(async () => (await fetch('/api/pdf/evaluation?cycle=${cyc.id}')).status)()`);
  ok(pdfEmp === 403, "an employee cannot export the PDF", String(pdfEmp));

  console.log("7. Dashboard + phone width");
  await showAllDashboard(service, "admin");
  await admin.goto("/dashboard");
  await admin.waitForText("نسبة الإنجاز", 15000);
  const cards = await admin.evaluate("[...document.querySelectorAll('main section[aria-labelledby^=card-]')].map(s => s.innerText)");
  const card = cards.find((c) => c.includes("نسبة الإنجاز")) ?? "";
  ok(!card.includes("قريباً") && card.includes("نسبة الإنجاز") && card.includes("فحص7"), "التقييم card is filled", card.slice(0, 120));
  await tech.goto(`/evaluations/${techEv.id}`);
  ok(await tech.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "evaluation screen: no horizontal scroll at 390px");
} catch (e) {
  failed++;
  console.log("  ✗ crashed:", e.message);
} finally {
  for (const p of [admin, tech, mgr]) p.close();
  await cleanup();
}
console.log(failed ? `\n${failed} e2e check(s) FAILED` : "\nAll Phase 7 e2e checks passed ✓");
await cleanupDb({ emptyLedger: false });
process.exit(failed ? 1 : 0);
