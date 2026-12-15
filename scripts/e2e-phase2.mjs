// Click-through test of the Phase 2 flows in a real (headless) browser, with the company's custody file
// as the test template (data/custody_sample.xlsx, never committed). Needs the app on BASE_URL and `npm run seed`.
// Starts from an empty custody ledger and leaves it empty again (dev reset), so the manual test starts clean.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const FILE = path.resolve("data/custody_sample.xlsx");
if (!existsSync(FILE)) {
  console.error("data/custody_sample.xlsx is missing (it is not in git).");
  process.exit(1);
}
const OUT = process.env.OUT ?? "";
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let failed = 0;
const ok = (cond, label, extra = "") => {
  console.log(`  ${cond ? "✓" : "✗"} ${label}${cond ? "" : " " + extra}`);
  if (!cond) failed++;
};
const reset = () => execFileSync(process.execPath, ["scripts/reset-custody.mjs", "--yes"], { stdio: "ignore" });
const menu = (p) => p.evaluate("[...document.querySelectorAll('nav[aria-label=\"القائمة الرئيسية\"] a')].map(a => a.innerText.trim())");
const stockCount = async () => (await service.from("v_stock").select("*", { count: "exact", head: true })).count;

async function upload(p) {
  await p.settle(1000); // hydrated, so React sees the change event
  await p.send("DOM.enable");
  const r = await p.send("Runtime.evaluate", { expression: "document.querySelector('input[type=file]')" });
  const s = await p.send("DOM.setFileInputFiles", { files: [FILE], objectId: r.result?.result?.objectId });
  if (s.error) throw new Error("upload: " + s.error.message);
}
async function pick(p, triggerLabel, optionText) {
  await p.clickExpr(`document.querySelector('[aria-label=${JSON.stringify(triggerLabel)}]')`);
  await sleep(300);
  await p.click(optionText, "[role=option]");
  await sleep(300);
}
/** fetch from inside the page (with its session cookies) */
const fetchIn = (p, url) =>
  p.evaluate(`fetch(${JSON.stringify(url)}).then(async r => ({ status: r.status, type: r.headers.get('content-type'),
    b64: r.ok && r.headers.get('content-type') === 'application/pdf' ? btoa(String.fromCharCode(...new Uint8Array(await r.arrayBuffer()))) : '' }))`);

reset();
// V3: the default dashboard is the 4 numbers; these checks need the section cards, so these users get a show-everything layout (removed in finally)
const DASH_USERS = ["admin", "pm1"];
const uid = async (u) => (await service.from("users").select("id").eq("username", u).maybeSingle()).data?.id;
for (const u of DASH_USERS) await service.from("user_prefs").upsert({ user_id: await uid(u), dashboard: { order: [], hidden: [], collapsed: [], bottom: [] }, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
const admin = await launch({ width: 1366, height: 900 });
const watcher = await launch({ width: 1366, height: 900 });
const other = await launch({ width: 390, height: 844 });

try {
  console.log("1. New roles");
  await other.login("guard1");
  const gm = await menu(other);
  ok(["شاشتي", "الإشعارات", "عهدتي", "بلاغ سريع", "تقييمي"].every((x) => gm.some((m) => m.includes(x))), "guard menu: شاشتي، الإشعارات، عهدتي، بلاغ سريع، تقييمي", JSON.stringify(gm));
  await other.goto("/custody");
  await other.settle();
  ok((await other.text()).includes("لا توجد عهدة على اسمك"), "guard: عهدتي is empty before the import");
  await other.logout();

  console.log("2. Opening import: preview");
  await admin.login("admin");
  await watcher.login("admin");
  await watcher.goto("/dashboard");
  await watcher.settle(1500);
  const before = await watcher.text();
  await admin.goto("/opening");
  await admin.settle();
  await upload(admin);
  await admin.waitForText("ربط الأعمدة", 20000);
  await admin.settle(800);
  const dateVal = await admin.evaluate("document.querySelector('input[type=date]').value");
  ok(dateVal === "2026-07-17", "date read from the file: 2026-07-17", dateVal);
  let t = await admin.text();
  ok(t.includes("25/25"), "all 25 columns mapped automatically");
  ok(t.includes("أسماء: اختر شخصاً واحداً"), "two-name column flagged");
  // طقم became a seed unit in V2 (0024), so only عدد and وحدة are unknown
  ok(t.includes("2 بانتظار القرار"), "2 unknown units listed (عدد، وحدة)");
  if (OUT) writeFileSync(path.join(OUT, "opening-preview.png"), await admin.screenshot());

  await pick(admin, "الوحدة عدد", "ربطها بـ حبة");
  await pick(admin, "الوحدة وحدة", 'وحدة جديدة "وحدة"');
  t = await admin.text();
  ok(t.includes("0 بانتظار القرار"), "units decided");
  ok(/196 مادة \(196 جديدة\)، 15 حائز، 297 سطر،\s*1 أخطاء/.test(t), "summary: 196 items (196 new), 15 holders, 297 lines, 1 error", t.match(/\d+ مادة[^\n]*/)?.[0]);
  const disabled = await admin.evaluate("[...document.querySelectorAll('button')].find(b => b.innerText.includes('تأكيد الاستيراد')).disabled");
  ok(disabled === true, "confirm disabled while an error exists");

  console.log("3. Confirm (skip the error row)");
  await admin.click("تخطّي الصفوف", "label");
  await sleep(300);
  await admin.click("تأكيد الاستيراد");
  await admin.waitForText("تم استيراد الرصيد الافتتاحي", 30000);
  await admin.settle();
  t = await admin.text();
  ok(t.includes("196") && t.includes("15") && t.includes("297"), "result card: 196 new items, 15 holders, 297 lines");
  ok((await stockCount()) === 297, "297 balances in v_stock", String(await stockCount()));
  if (OUT) writeFileSync(path.join(OUT, "opening-result.png"), await admin.screenshot());

  console.log("4. Dashboard updates live");
  let live = false;
  for (let i = 0; i < 20 && !live; i++) {
    await sleep(500);
    const now = await watcher.text();
    live = now !== before && /حائزي عهدة/.test(now) && !/0 حائزي عهدة\n[\s\S]*0 حائزي عهدة[\s\S]*0 حائزي عهدة[\s\S]*0 حائزي عهدة/.test(now);
  }
  ok(live, "dashboard cards changed without reload");
  if (OUT) writeFileSync(path.join(OUT, "dashboard-after.png"), await watcher.screenshot());

  console.log("5. PDF receipts");
  const imp = (await service.from("opening_imports").select("id").is("reversed_at", null).single()).data;
  const all = await fetchIn(admin, `/api/pdf/custody?import=${imp.id}`);
  ok(all.status === 200 && all.type === "application/pdf" && atob(all.b64).startsWith("%PDF"), "all receipts PDF (admin)", `${all.status} ${all.type}`);
  if (OUT && all.b64) writeFileSync(path.join(OUT, "receipts.pdf"), Buffer.from(all.b64, "base64"));
  const pages = (atob(all.b64).match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  ok(pages >= 15, `one receipt per holder (${pages} pages ≥ 15)`);

  console.log("6. Re-upload is refused");
  await admin.goto("/opening");
  await admin.settle();
  await upload(admin);
  await admin.waitForText("هذا الملف استُورد", 20000);
  ok(true, "same file blocked");

  console.log("7. Guard and project manager see only their part");
  await other.login("guard1");
  await other.goto("/custody");
  await other.settle();
  t = await other.text();
  ok(t.includes("بركة 23") && !t.includes("بركة 24"), "guard1 sees his custody in بركة 23 only");
  const gh = await other.evaluate("document.querySelector('a[href^=\"/api/pdf/custody?holder=\"]')?.getAttribute('href')");
  const gpdf = await fetchIn(other, gh);
  ok(gpdf.status === 200 && gpdf.type === "application/pdf", "guard1 prints his receipt");
  if (OUT && gpdf.b64) writeFileSync(path.join(OUT, "guard1.pdf"), Buffer.from(gpdf.b64, "base64"));
  const p24 = (await service.from("projects").select("id").eq("name", "بركة 24").single()).data.id;
  const denied = await fetchIn(other, `/api/pdf/custody?project=${p24}`);
  ok(denied.status === 404, "guard1 cannot print بركة 24", String(denied.status));
  await other.logout();
  await other.login("pm1");
  const p23 = (await service.from("projects").select("id").eq("name", "بركة 23").single()).data.id;
  ok((await fetchIn(other, `/api/pdf/custody?project=${p23}`)).status === 200, "pm1 prints بركة 23");
  ok((await fetchIn(other, `/api/pdf/custody?project=${p24}`)).status === 404, "pm1 cannot print بركة 24");
  await other.goto("/dashboard");
  await other.settle(1500);
  t = await other.text();
  ok(t.includes("بركة 23") && t.includes("بركة 25") && !t.includes("بركة 24"), "pm1 dashboard: only his projects");
  await other.logout();

  console.log("8. Reverse with a reason");
  await admin.goto("/opening");
  await admin.settle();
  await admin.click("عكس الاستيراد");
  await sleep(400);
  await admin.fill("confirm-reason", "اختبار العكس");
  await admin.clickExpr("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.includes('عكس الاستيراد'))");
  await admin.waitForText("تم عكس الاستيراد", 20000);
  ok((await stockCount()) === 0, "balances back to 0");
  const { count: corrections } = await service.from("transfers").select("*", { count: "exact", head: true }).eq("type", "correction");
  ok(corrections === 15, "15 correction transfers recorded", String(corrections));
  const { count: opening } = await service.from("transfers").select("*", { count: "exact", head: true }).eq("type", "opening");
  ok(opening === 15, "opening transfers kept, not edited or deleted", String(opening));
  const { count: audited } = await service.from("audit_log").select("*", { count: "exact", head: true }).eq("table_name", "transfers").eq("reason", "اختبار العكس");
  ok(audited >= 15, "corrections audited with the reason", String(audited));

  console.log("9. Import again after the reversal");
  await admin.goto("/opening");
  await admin.settle();
  await upload(admin);
  await admin.waitForText("ربط الأعمدة", 20000);
  await admin.settle(800);
  t = await admin.text();
  ok(t.includes("كل وحدات الملف معروفة"), "unit decisions remembered (aliases)");
  ok(/196 مادة \(0 جديدة\)/.test(t), "items now exist (0 new)");
  await admin.click("تخطّي الصفوف", "label");
  await admin.click("تأكيد الاستيراد");
  await admin.waitForText("تم استيراد الرصيد الافتتاحي", 30000);
  ok((await stockCount()) === 297, "297 balances again");

  console.log("10. Items");
  await admin.goto("/items");
  await admin.settle();
  t = await admin.text();
  ok(t.includes("196 مادة"), "items list shows 196 items");
  if (OUT) writeFileSync(path.join(OUT, "items.png"), await admin.screenshot());
} catch (e) {
  failed++;
  console.log("  ✗ crashed:", e.message);
  if (OUT) writeFileSync(path.join(OUT, "crash.png"), await admin.screenshot());
} finally {
  for (const u of DASH_USERS) await service.from("user_prefs").update({ dashboard: {} }).eq("user_id", await uid(u));
  admin.close();
  watcher.close();
  other.close();
  reset();
}

console.log(failed ? `\n✗ ${failed} Phase 2 e2e checks failed` : "\nAll Phase 2 e2e checks passed ✓");
await cleanupDb({ emptyLedger: true });
process.exit(failed ? 1 : 0);
