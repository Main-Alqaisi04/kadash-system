// Test of V2 batch C: notification categories, live bell (Realtime), mute switch, admin messages with read receipts,
// WhatsApp buttons, rating Excel exports (one row per rating, no duplicates), long-lived session cookie.
// Needs the app on BASE_URL and `npm run seed`. Test data is removed afterwards.
import { createClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";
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
const started = new Date().toISOString();
const TAG = "فحصC";
let ticketId = null;

async function cleanup() {
  await service.from("customer_feedback").delete().like("name", `${TAG}%`);
  if (ticketId) { await service.from("ticket_events").delete().eq("ticket_id", ticketId); await service.from("maintenance_tickets").delete().eq("id", ticketId); }
  await service.from("admin_messages").delete().like("title", `${TAG}%`);
  await service.from("notifications").delete().gte("created_at", started);
  await service.from("user_prefs").delete().in("user_id", [await uid("driver"), await uid("admin")]);
}
await cleanup();
const desk = await launch({ width: 1366, height: 900 });
const phone = await launch({ width: 390, height: 844 });
try {
  const driverId = await uid("driver");
  const adminId = await uid("admin");

  console.log("1. Categories");
  const kinds = { transfer_pending: "transfer", request_red: "request", close_approval: "approval", incident_damaged: "damage", incident_lost: "lost", evaluation_new: "evaluation", feedback_unhappy: "feedback", message: "message", sla_late: "general" };
  let allOk = true;
  for (const [kind, cat] of Object.entries(kinds)) {
    const id = (await service.rpc("_notify", { p_user: driverId, p_sev: "info", p_kind: kind, p_title: `${TAG} ${kind}`, p_body: null, p_link: null })).data;
    const got = (await service.from("notifications").select("category").eq("id", id).single()).data?.category;
    if (got !== cat) { allOk = false; console.log("   ", kind, got, "≠", cat); }
  }
  ok(allOk, "every kind lands in its category");

  console.log("2. Live bell, mute switch");
  await service.from("notifications").delete().gte("created_at", started);
  await desk.login("admin");
  await desk.goto("/dashboard");
  const bellOf = () => desk.evaluate(`document.querySelector('a[href="/notifications"]')?.getAttribute('aria-label') ?? ''`);
  const label0 = await bellOf();
  await service.rpc("_notify", { p_user: adminId, p_sev: "urgent", p_kind: "message", p_title: `${TAG} حي`, p_body: "نص", p_link: "/home" });
  let label1 = label0;
  for (let i = 0; i < 30 && label1 === label0; i++) { await sleep(300); label1 = await bellOf(); }
  ok(label1 !== label0 && /غير مقروءة/.test(label1), "the bell count rises without reloading", `${label0} → ${label1}`);
  await phone.login("driver");
  await phone.goto("/home");
  await service.rpc("_notify", { p_user: driverId, p_sev: "urgent", p_kind: "message", p_title: `${TAG} حي`, p_body: "نص", p_link: "/home" });
  let shown = false;
  for (let i = 0; i < 30 && !shown; i++) { await sleep(300); shown = (await phone.text()).includes(`${TAG} حي`); }
  ok(shown, "a toast shows the new notification at once (every account, even without a bell)");
  ok(await phone.evaluate(`!!document.querySelector('button[role=switch][aria-label*="صوت الإشعارات"]')`), "sound switch next to the bell");
  await phone.evaluate(`[...document.querySelectorAll('button[role=switch][aria-label*="صوت الإشعارات"]')].find((b) => b.getBoundingClientRect().width > 0).click()`);
  await sleep(1200);
  ok((await service.from("user_prefs").select("sound_muted").eq("user_id", driverId).single()).data?.sound_muted === true, "mute is saved for the account");
  await phone.goto("/account");
  ok(await phone.evaluate(`[...document.querySelectorAll('button[role=switch]')].some((b) => b.innerText.includes('الصوت مكتوم'))`), "حسابي shows the same state");
  await phone.click("الصوت مكتوم", "button");
  await sleep(1000);
  ok((await service.from("user_prefs").select("sound_muted").eq("user_id", driverId).single()).data?.sound_muted === false, "unmuting from حسابي works");
  const cookies = (await phone.send("Network.getAllCookies")).result?.cookies ?? [];
  const sess = cookies.filter((c) => /^sb-.*auth-token/.test(c.name));
  ok(sess.length > 0 && sess.every((c) => c.expires > Date.now() / 1000 + 300 * 86400), "session cookie lives about a year (stay signed in)", JSON.stringify(sess.map((c) => c.expires)));

  console.log("3. Notifications page filter");
  await phone.goto("/notifications");
  ok(await phone.evaluate(`document.querySelectorAll('[data-category]').length > 0`), "rows carry their category");
  await phone.click("رسائل", "[role=radio]");
  ok(await phone.evaluate(`[...document.querySelectorAll('[data-category]')].every((e) => e.dataset.category === 'message')`), "the filter keeps only that category");

  console.log("4. Admin messages");
  const ad = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  await ad.auth.signInWithPassword({ email: "admin@ops.internal", password: "Demo-2026!" });
  const dr = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  await dr.auth.signInWithPassword({ email: "driver@ops.internal", password: "Demo-2026!" });
  ok(!!(await dr.rpc("send_admin_message", { p_title: TAG, p_body: "x", p_priority: "normal", p_users: [], p_roles: [], p_all: true })).error, "an employee cannot send messages");
  const sent = await ad.rpc("send_admin_message", { p_title: `${TAG} رسالة`, p_body: "اجتماع غداً", p_priority: "urgent", p_users: [], p_roles: ["driver"], p_all: false });
  ok(!sent.error && sent.data.count >= 1, "the admin sends to a whole role", sent.error?.message);
  const n = (await service.from("notifications").select("severity, category").eq("user_id", driverId).like("title", `%${TAG} رسالة`).single()).data;
  ok(n?.severity === "urgent" && n?.category === "message", "urgent message = urgent notification in the messages category");
  await phone.goto("/home");
  ok((await phone.text()).includes("رسائل من الإدارة") && (await phone.text()).includes("اجتماع غداً"), "it shows on شاشتي");
  await phone.click("تم الاطلاع", "button");
  await sleep(1200);
  await desk.goto("/messages");
  const mtxt = await desk.text();
  ok(mtxt.includes(`${TAG} رسالة`) && /قرأها 1/.test(mtxt), "the admin sees the read receipt");
  ok(await desk.evaluate(`!!document.querySelector('[data-message] a[data-whatsapp]')`), "WhatsApp share button on the message");

  console.log("5. WhatsApp buttons");
  await desk.goto("/dashboard");
  ok(await desk.evaluate(`!!document.querySelector('a[data-whatsapp][href^="https://wa.me/"]')`), "dashboard summary via WhatsApp");
  await desk.goto("/warehouse/receive");
  const rc = await desk.evaluate(`!!document.querySelector('a[data-whatsapp]')`);
  ok(rc || !(await desk.text()).includes("الإيصال"), "receipts can be sent via WhatsApp (when a receipt exists)");

  console.log("6. Rating exports");
  const proj = (await service.from("projects").select("id, name").limit(1).single()).data;
  const mkFb = (extra) => service.from("customer_feedback").insert({ name: `${TAG} زبون`, phone: "0501112233", project_id: proj.id, apartment_no_text: "12", address_text: "حي", satisfied: true, answers: [{ label: "جودة التشطيب", score: 3 }, { label: "نظافة الشقة عند التسليم", score: 2 }], notes: "ممتاز", ...extra });
  await mkFb({ kind: "apartment" });
  await mkFb({ kind: "apartment", name: `${TAG} زبون 2`, satisfied: false, answers: [{ label: "جودة التشطيب", score: 1 }], notes: null });
  const tech = await uid("tech");
  const tk = (await service.from("maintenance_tickets").insert({ ticket_no: "TKT-فحصC", source: "internal", requester_name: "x", problem_type: "سباكة", description: "فحصC", status: "closed", assigned_to: tech, completed_at: new Date().toISOString() }).select("id").single()).data;
  ticketId = tk.id;
  await mkFb({ kind: "maintenance", ticket_id: tk.id, answers: [{ label: "سرعة الاستجابة", score: 3 }] });
  const dl = async (kind) => {
    const b64 = await desk.evaluate(`fetch('/api/customers/export?kind=${kind}').then(async (r) => { const b = new Uint8Array(await r.arrayBuffer()); let s=''; for (const x of b) s += String.fromCharCode(x); return r.status + ':' + btoa(s); })`);
    const [status, data] = [b64.split(":")[0], b64.slice(b64.indexOf(":") + 1)];
    return { status, wb: XLSX.read(data, { type: "base64" }) };
  };
  const a = await dl("apartment");
  ok(a.status === "200", "apartment export answers 200");
  const ar = XLSX.utils.sheet_to_json(a.wb.Sheets[a.wb.SheetNames[0]], { header: 1 });
  const head = ar[0].join("|");
  ok(["التاريخ", "اسم الزبون", "الهاتف", "المشروع", "رقم الشقة", "العنوان", "راضٍ / غير راضٍ", "جودة التشطيب", "الملاحظات"].every((h) => head.includes(h)), "apartment columns incl. one per question", head);
  const mine = ar.filter((r) => String(r[1] ?? "").startsWith(TAG));
  ok(mine.length === 2, "one row per rating, no duplicates", String(mine.length));
  const dbCount = (await service.from("customer_feedback").select("id", { count: "exact", head: true }).eq("kind", "apartment")).count;
  ok(ar.length - 1 === dbCount, "the file is complete (every rating)", `${ar.length - 1} vs ${dbCount}`);
  const m = await dl("maintenance");
  const mr = XLSX.utils.sheet_to_json(m.wb.Sheets[m.wb.SheetNames[0]], { header: 1 });
  const mh = mr[0].join("|");
  ok(["رقم التذكرة", "اسم الفني", "تاريخ الإنجاز", "سرعة الاستجابة"].every((h) => mh.includes(h)), "maintenance columns: ticket no., technician, completion date", mh);
  const mm = mr.filter((r) => String(r[1] ?? "") === "TKT-فحصC");
  ok(mm.length === 1 && String(mm[0].join("|")).includes("عمر"), "maintenance row has the technician", JSON.stringify(mm));
  await desk.goto("/customers/ratings");
  ok(await desk.evaluate(`!!document.querySelector('[data-testid=export-ratings]')`), "export button on تقييمات الشقق");
  const a2 = await desk.evaluate(`fetch('/api/customers/export?kind=apartment&from=2099-01-01').then((r) => r.status)`);
  ok(a2 === 200, "date filter accepted");
} catch (e) {
  failed++;
  console.log("  ✗ test crashed:", e.message);
} finally {
  desk.close();
  phone.close();
  await cleanup().catch((e) => console.log("cleanup:", e.message));
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
await cleanupDb({ emptyLedger: false });
process.exit(failed ? 1 : 0);
