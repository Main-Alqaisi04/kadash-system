// Browser test of Phases 8 + 9: bell count, History (search, filter, archive, Excel/PDF), dashboard top numbers + feed,
// فريقي bulk approval of a mandatory close, global search, "الدخول كهذا المستخدم" with the red bar and the way back.
// Needs the app on BASE_URL and `npm run seed`. Data is named "فحص89" and removed afterwards; settings are restored.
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
const started = new Date().toISOString();
const z = "00000000-0000-0000-0000-000000000000";
const approvalsBefore = (await service.from("settings").select("value").eq("key", "approvals").single()).data.value;
const uid = async (name) => (await service.from("users").select("id").eq("username", name).single()).data.id;

async function cleanup() {
  const inc = ((await service.from("incidents").select("id").like("comment", "فحص89%")).data ?? []).map((i) => i.id);
  const cas = ((await service.from("close_approvals").select("id").in("ref_id", [...inc, z])).data ?? []).map((c) => c.id);
  await service.from("tasks").delete().in("ref_id", [...cas, z]);
  await service.from("close_approvals").delete().in("ref_id", [...inc, z]);
  await service.from("history_flags").delete().in("ref_id", [...inc, z]);
  await service.from("tasks").delete().in("ref_id", [...inc, z]);
  await service.from("incidents").delete().in("id", [...inc, z]);
  await service.from("notifications").delete().gte("created_at", started);
  await service.from("impersonations").delete().gte("started_at", started);
  await service.from("settings").update({ value: approvalsBefore }).eq("key", "approvals");
}
await cleanup();
const admin = await launch({ width: 1366, height: 900 });
try {
  const keeperId = await uid("keeper");
  const adminId = await uid("admin");

  console.log("1. Data: one closed report, one waiting for approval");
  const base = { kind: "lost", qty: 1, reporter_id: keeperId, reporter_name: "يوسف" };
  const closed = (await service.from("incidents").insert({ ...base, doc_no: "INC-فحص89-1", comment: "فحص89 مغلق", status: "closed", resolution: "no_action", resolution_note: "x", resolved_at: new Date().toISOString() }).select("id").single()).data;
  ok(!!closed, "closed report created");
  await service.from("settings").update({ value: { ...approvalsBefore, ops: { ...approvalsBefore.ops, incident: { required: true, approver: "manager", role_key: null } } } }).eq("key", "approvals");
  const open = (await service.from("incidents").insert({ ...base, doc_no: "INC-فحص89-2", comment: "فحص89 ينتظر", status: "open" }).select("id").single()).data;
  const mgr = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  await mgr.auth.signInWithPassword({ email: "mgr.warehouse@ops.internal", password: "Demo-2026!" });
  const c = await mgr.rpc("close_incident", { p_id: open.id, p_resolution: "no_action", p_holder: null, p_condition: null, p_note: "فحص89" });
  ok(!c.error, "the manager asks to close (approval required)", c.error?.message);
  await service.rpc("_notify", { p_user: adminId, p_sev: "urgent", p_kind: "t89", p_title: "فحص89 تنبيه عاجل", p_body: null, p_link: null });

  console.log("2. Bell + dashboard");
  await admin.login("admin");
  await showAllDashboard(service, "admin");
  await admin.goto("/dashboard");
  await admin.waitForText("معلق", 15000);
  const bell = await admin.evaluate(`document.querySelector('a[href="/notifications"]')?.getAttribute('aria-label') ?? ''`);
  ok(/غير مقروءة/.test(bell), "the bell shows an unread count", bell);
  const top = await admin.evaluate(`document.querySelector('[data-testid=top-numbers]')?.innerText ?? ''`);
  ok(["الطلبات المعلقة", "الحالات الحرجة", "مهام الصيانة الجارية", "طلبات بانتظار الاعتماد", "تقييمات الزبائن"].every((l) => top.includes(l)), "five top numbers", top.replace(/\n/g, " "));
  ok(await admin.evaluate(`!!document.querySelector('[data-testid=live-feed]')`), "the live event feed is shown");

  console.log("3. فريقي: bulk approval");
  await admin.goto("/team");
  ok(await admin.waitForText("بانتظار اعتمادي (1)", 10000), "one item waits for the admin");
  await admin.click("تحديد الكل", "button");
  await admin.click("اعتماد المحدد", "button");
  ok(await admin.waitForText("تم اعتماد 1", 10000), "bulk approval toast");
  await sleep(600);
  ok((await service.from("incidents").select("status").eq("id", open.id).single()).data.status === "closed", "the operation closed after approval");

  console.log("4. History");
  await admin.goto("/history?q=" + encodeURIComponent("فحص89"));
  ok(await admin.waitForText("INC-فحص89-1", 10000), "search finds the closed report");
  const t = await admin.text();
  ok(t.includes("INC-فحص89-2") && t.includes("Excel") && t.includes("PDF"), "both closed reports + export buttons");
  const pdf = await admin.evaluate(`(async () => { const r = await fetch('/api/pdf/history?q=${encodeURIComponent("فحص89")}'); const b = new Uint8Array(await r.arrayBuffer()); return r.status + ':' + r.headers.get('content-type') + ':' + String.fromCharCode(...b.slice(0, 4)); })()`);
  ok(pdf === "200:application/pdf:%PDF", "History PDF endpoint returns a PDF", pdf);
  await admin.goto("/history?q=" + encodeURIComponent("فحص89") + "&kind=ticket");
  await admin.settle();
  ok(!(await admin.text()).includes("INC-فحص89-1"), "the type filter hides other kinds");
  await admin.goto("/history?q=" + encodeURIComponent("فحص89"));
  await admin.waitForText("INC-فحص89-1", 10000);
  await admin.click("أرشفة", "button");
  ok(await admin.waitForText("نُقلت إلى الأرشيف", 10000), "archive toast");
  await admin.goto("/history?archived=1&q=" + encodeURIComponent("فحص89"));
  ok(await admin.waitForText("INC-فحص89-", 10000), "the archived item shows in the archive view");
  ok(((await service.from("incidents").select("id").eq("id", closed.id)).data ?? []).length === 1, "nothing was deleted");

  console.log("5. Global search");
  await admin.goto("/dashboard");
  await admin.waitForText("معلق", 15000);
  await sleep(1500); // let React hydrate before clicking
  await admin.clickExpr(`[...document.querySelectorAll("header button")].find((b) => b.textContent.includes("بحث شامل"))`);
  await sleep(400);
  await admin.fill("شاشة، مادة، شخص، شقة، رقم سند أو تذكرة…", "INC-فحص89");
  ok(await admin.waitForText("البلاغات", 8000), "search finds the report number");

  console.log("6. الدخول كهذا المستخدم");
  await admin.goto(`/users/${keeperId}`);
  await admin.waitForText("الدخول كهذا المستخدم", 10000);
  await admin.click("الدخول كهذا المستخدم", "button");
  ok(await admin.waitForText("أنت داخل كـ", 15000), "the red bar appears");
  ok((await admin.text()).includes("يوسف"), "the bar names the user");
  await admin.goto("/users");
  ok(await admin.waitForText("لا تملك", 8000) || (await admin.evaluate("location.pathname")) !== "/users", "inside the account, admin-only screens are closed");
  await admin.goto("/home");
  await admin.click("رجوع لحسابي", "button");
  ok(await admin.waitForUrl((u) => u.startsWith("/users"), 15000), "back to the admin's own screens");
  ok(!(await admin.text()).includes("أنت داخل كـ"), "the bar is gone");
  const ev = ((await service.from("audit_log").select("action").eq("actor_id", adminId).eq("target_user_id", keeperId).in("action", ["impersonate_start", "impersonate_end"]).gte("created_at", started)).data ?? []).map((r) => r.action).sort();
  ok(ev.join() === "impersonate_end,impersonate_start", "entering and leaving are in the audit log", ev.join());
} catch (e) {
  failed++;
  console.log("  ✗ crashed:", e.message);
} finally {
  admin.close();
  await cleanup();
}
console.log(failed ? `\n${failed} e2e check(s) FAILED` : "\nAll Phase 8+9 e2e checks passed ✓");
await cleanupDb({ emptyLedger: false });
process.exit(failed ? 1 : 0);
