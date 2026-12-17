// Round 2 · customer portal items 19-22: optional map link, project «أخرى», new / closed projects, the forms a link offers
// (one → opens directly, several → buttons), and the new «طلب تصميم» form with its list, status flow and export.
// Needs the app on :3000 and `npm run seed`. Removes what it creates.
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const TOKEN = "testR2portalTOKEN" + "B".repeat(20);
const MAP = "https://maps.app.goo.gl/abc123XYZ";
let failed = 0;
const ok = (c, l, x = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : " " + x}`); if (!c) failed++; };
const started = new Date().toISOString();
const previous = ((await service.from("portal_links").select("id").eq("active", true)).data ?? []).map((l) => l.id);
const hash = createHash("sha256").update(TOKEN).digest("hex");
async function setLink(forms) {
  await service.from("portal_links").update({ active: false }).eq("active", true);
  await service.from("portal_links").delete().eq("token_hash", hash);
  await service.from("portal_links").insert({ token_hash: hash, active: true, forms });
}
async function choose(p, label, text) {
  for (let i = 0; i < 60 && !(await p.evaluate(`[...document.querySelectorAll('select[aria-label=${JSON.stringify(label)}]')].some((s) => [...s.options].some((o) => o.textContent.includes(${JSON.stringify(text)})))`)); i++) await sleep(150);
  const done = await p.evaluate(`(() => { const s = [...document.querySelectorAll('select[aria-label=${JSON.stringify(label)}]')].pop(); const o = [...s.options].find((o) => o.textContent.includes(${JSON.stringify(text)})); if (!o) return 'no option'; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value); s.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; })()`);
  if (done !== "ok") throw new Error(`choose ${label}/${text}: ${done}`);
  await sleep(300);
}
const options = (p, label) => p.evaluate(`[...(document.querySelector('select[aria-label=${JSON.stringify(label)}]')?.options ?? [])].map((o) => o.textContent.trim())`);
const phone = await launch({ width: 360, height: 780 });
const admin = await launch({ width: 1366, height: 900 });
const BASE = `/c/${TOKEN}`;
const tmpProject = "فحصR2 مشروع مؤقت";
try {
  console.log("1. Forms per link");
  await setLink(["design"]);
  await phone.goto(BASE);
  await sleep(1500);
  ok((await phone.evaluate("location.pathname")).endsWith("/design"), "one form: the link opens it directly");
  await setLink(["maintenance", "rating"]);
  await phone.goto(BASE);
  ok(await phone.waitForText("طلب صيانة") && (await phone.text()).includes("تقييم الشقة") && !(await phone.text()).includes("طلب تصميم"), "an old-style link offers two buttons, no design");
  await phone.goto(`${BASE}/design`);
  ok((await phone.text()).includes("لا يتيح هذا النموذج"), "a form the link does not offer is refused");
  await setLink(["maintenance", "rating", "design"]);
  await phone.goto(BASE);
  ok(await phone.waitForText("طلب تصميم"), "three forms: three big buttons");

  console.log("2. Projects: new appear, closed are hidden, «أخرى» is last");
  const { data: tp } = await service.from("projects").insert({ name: tmpProject }).select("id").single();
  await phone.goto(`${BASE}/request`);
  await sleep(1200);
  let opts = await options(phone, "المشروع");
  ok(opts.includes(tmpProject), "a new project is in the list at once");
  ok(opts.at(-1) === "أخرى", "the last option is «أخرى»");
  await service.from("projects").update({ status: "done" }).eq("id", tp.id);
  await phone.goto(`${BASE}/request`);
  await sleep(1200);
  opts = await options(phone, "المشروع");
  ok(!opts.includes(tmpProject), "a finished project is hidden from new requests");

  console.log("3. Maintenance request outside the projects, with a map link");
  await phone.goto(`${BASE}/request`);
  await phone.fill("الاسم", "زبون خارجي");
  await phone.fill("رقم الهاتف", "0501112233");
  await choose(phone, "المشروع", "أخرى");
  ok(await phone.waitForText("اسم المشروع / العنوان"), "«أخرى» asks for a free name / address");
  await phone.fill("رابط الموقع", "ليس رابطاً");
  await phone.click("كهرباء", "[role=radio]");
  await phone.fill("وصف العطل", "عطل خارجي");
  await sleep(2800);
  await phone.click("إرسال الطلب", "button");
  await sleep(500);
  ok(await phone.waitForText("اكتب اسم المشروع أو العنوان"), "the free text is required");
  await phone.fill("اسم المشروع أو العنوان", "عمارة النور شارع الجامعة");
  await phone.click("إرسال الطلب", "button");
  ok(await phone.waitForText("رابط الموقع غير صحيح"), "a text that is not a link is refused");
  await phone.fill("رابط الموقع", MAP);
  await phone.click("إرسال الطلب", "button");
  ok(await phone.waitForText("وصلنا طلبك", 15000), "sent");
  const tk = (await service.from("maintenance_tickets").select("id, ticket_no, outside_project, project_other, location_url, project_id").gte("created_at", started).single()).data;
  ok(tk.outside_project && tk.project_id === null && tk.project_other === "عمارة النور شارع الجامعة" && tk.location_url === MAP, "stored: outside project, free text, map link");
  await admin.login("admin");
  await admin.goto(`/maintenance/${tk.id}`);
  ok(await admin.waitForText("خارج المشاريع") && (await admin.text()).includes("افتح في الخرائط"), "the ticket shows «خارج المشاريع» and the map button");
  ok((await admin.evaluate(`[...document.querySelectorAll('a')].some((a) => a.href === ${JSON.stringify(MAP)})`)), "the map button uses the customer's link");

  console.log("4. طلب تصميم");
  await phone.goto(`${BASE}/design`);
  await phone.fill("الاسم", "زبون تصميم");
  await phone.fill("رقم الهاتف", "0509998877");
  await choose(phone, "المشروع", "أخرى");
  await phone.fill("اسم المشروع أو العنوان", "فيلا الورد");
  await phone.fill("المساحة", "180");
  await phone.fill("رابط الموقع", MAP);
  await phone.fill("وصف الطلب", "تصميم داخلي لغرفة المعيشة");
  await sleep(2800);
  await phone.click("إرسال الطلب", "button");
  ok(await phone.waitForText("وصلنا طلب التصميم", 15000), "design request sent");
  const dr = (await service.from("design_requests").select("*").gte("created_at", started).single()).data;
  ok(dr.outside_project && dr.area_m2 == 180 && dr.location_url === MAP && dr.status === "new" && /^DSN-\d{4}-\d{5}$/.test(dr.request_no), "stored with area, map link and a number", dr.request_no);
  ok(((await service.from("notifications").select("id").eq("kind", "design_new")).data ?? []).length >= 1, "the design manager / admins were notified");
  await admin.goto("/customers/design");
  ok(await admin.waitForText("زبون تصميم") && (await admin.text()).includes("خارج المشاريع"), "the admin sees it in «طلبات التصميم»");
  await admin.click("بدء العمل", "button");
  ok(await admin.waitForText("الطلب قيد التنفيذ"), "start work toast");
  ok((await service.from("design_requests").select("status").eq("id", dr.id).single()).data.status === "in_progress", "status in_progress");
  ok(await admin.waitForText("تم الإنجاز"), "the finish button appears");
  await admin.click("تم الإنجاز", "button");
  await sleep(1500);
  ok((await service.from("design_requests").select("status").eq("id", dr.id).single()).data.status === "done", "status done");
  const exp = await admin.evaluate(`fetch('/api/export?section=design&format=xlsx').then((r) => r.status + ':' + r.headers.get('content-type'))`);
  ok(exp.startsWith("200:") && exp.includes("spreadsheet"), "Excel export works", exp);
  await admin.goto("/dashboard");
  ok((await service.rpc("dash_counts")).data.design_new === 0, "dashboard counter reads the design requests");
  ok(((await service.from("role_screens").select("screen_key, roles!inner(key)").eq("screen_key", "customers.design").eq("roles.key", "mgr_design")).data ?? []).length === 1, "the design manager has the screen");

  console.log("5. Sticker forms of a project");
  const proj = (await service.from("projects").select("id, name").eq("name", "بركة 24").single()).data;
  await admin.goto(`/projects/${proj.id}/qr`);
  ok(await admin.waitForText("النماذج التي تفتحها ملصقات هذا المشروع"), "the QR page offers the forms picker");
  await admin.evaluate(`[...document.querySelectorAll('button[aria-pressed]')].find((b) => b.innerText.includes('طلب تصميم')).click()`);
  await admin.click("حفظ لكل الشقق", "button");
  ok(await admin.waitForText("تم حفظ النماذج لكل ملصقات المشروع"), "saved for the whole project");
  const toks = (await service.from("apartment_tokens").select("forms, token, apartments!inner(floors!inner(buildings!inner(project_id)))").eq("apartments.floors.buildings.project_id", proj.id)).data ?? [];
  ok(toks.length > 0 && toks.every((t) => t.forms.includes("design")), "every apartment token of the project offers design");
  await phone.goto(`/c/${toks[0].token}`);
  ok(await phone.waitForText("طلب تصميم"), "the sticker link now shows the design button");
  await service.from("apartment_tokens").update({ forms: ["maintenance", "rating"] }).in("token", toks.map((t) => t.token));
  await service.from("projects").update({ portal_forms: null }).eq("id", proj.id);
} catch (e) {
  failed++;
  console.log("  ✗ crashed:", e.message);
} finally {
  phone.close(); admin.close();
  await service.from("projects").delete().eq("name", tmpProject);
  const tks = ((await service.from("maintenance_tickets").select("id").gte("created_at", started)).data ?? []).map((t) => t.id);
  const z = "00000000-0000-0000-0000-000000000000";
  const ph = ((await service.from("design_request_photos").select("path")).data ?? []).map((p) => p.path);
  if (ph.length) await service.storage.from("ticket-photos").remove(ph);
  await service.from("tasks").delete().in("ref_id", [...tks, z]);
  await service.from("maintenance_tickets").delete().in("id", [...tks, z]);
  await service.from("design_requests").delete().gte("created_at", started);
  await service.from("portal_submissions").delete().gte("created_at", started);
  await service.from("portal_links").delete().eq("token_hash", hash);
  if (previous.length) await service.from("portal_links").update({ active: true, revoked_at: null }).in("id", previous);
  await service.from("notifications").delete().gte("created_at", started);
  await cleanupDb();
}
console.log(failed ? `\n${failed} portal e2e check(s) FAILED` : "\nAll Round 2 portal checks passed ✓");
process.exit(failed ? 1 : 0);
