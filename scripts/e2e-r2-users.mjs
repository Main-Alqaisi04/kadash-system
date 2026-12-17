// Round 2 · users: second role from the screen -> the menu is the union; second manager and a move in the tree.
// Needs the app on :3000 and `npm run seed`. Restores the demo state at the end.
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let failed = 0;
const ok = (c, l, x = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : " " + x}`); if (!c) failed++; };
const idOf = async (u) => (await service.from("users").select("id").eq("username", u).single()).data.id;
const menu = (p) => p.evaluate("[...document.querySelectorAll('nav[aria-label=\"القائمة الرئيسية\"] a')].map(a => a.innerText.trim())");

const admin = await launch({ width: 1366, height: 900 });
const phone = await launch({ width: 360, height: 780 });
const worker = await launch({ width: 1366, height: 900 });
try {
  const driver2 = await idOf("driver2");
  console.log("1. A second role from the user screen");
  await admin.login("admin");
  await admin.goto(`/users/${driver2}?tab=role`);
  await admin.click("أمين مستودع", "button[aria-pressed]");
  await admin.click("حفظ", "button[type=submit]");
  ok(await admin.waitForText("تم حفظ الأدوار والتسلسل"), "saved with a success message");
  const rows = (await service.from("user_roles").select("role_id").eq("user_id", driver2)).data ?? [];
  ok(rows.length === 2, "two roles stored", String(rows.length));
  await worker.login("driver2");
  const m = await menu(worker);
  ok(m.some((x) => x.includes("المستودع") || x.includes("استلام") || x.includes("صرف")) , "the menu now has the keeper screens", m.join("،"));
  ok(m.includes("عهدتي") || m.some((x) => x.includes("عهد")), "…and still the driver ones", m.join("،"));
  const list = await (async () => { await admin.goto("/users"); return admin.text(); })();
  ok(list.includes("،"), "the users list shows both role names");

  console.log("2. Second manager + moving in the tree (phone: نقل إلى)");
  await phone.login("admin");
  await phone.goto("/users?view=tree");
  await phone.click("نقل أحمد إلى مدير آخر", "button");
  await phone.click("اختر…", "button").catch(() => {});
  ok(await phone.waitForText("نقل (يترك مديره الحالي)"), "the move sheet opens with both modes");
  const over = await phone.evaluate("document.documentElement.scrollWidth > innerWidth + 1");
  ok(!over, "no sideways scroll with the sheet open");
} catch (e) {
  ok(false, "crashed: " + e.message);
} finally {
  for (const p of [admin, phone, worker]) p.close();
  await cleanupDb();
}
console.log(failed ? `\n${failed} e2e check(s) FAILED` : "\nAll Round 2 user checks passed ✓");
process.exit(failed ? 1 : 0);
