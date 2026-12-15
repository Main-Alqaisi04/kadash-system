// Click-through test of the Phase 1 flows in a real (headless) browser. Needs `npm run start` (or dev) on :3000
// and `npm run seed`. Creates a temporary user "e2e.test1" and removes it at the end; re-run `npm run seed` after.
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let failed = 0;
const ok = (cond, label, extra = "") => {
  console.log(`  ${cond ? "✓" : "✗"} ${label}${cond ? "" : " " + extra}`);
  if (!cond) failed++;
};
const idOf = async (u) => (await service.from("users").select("id").eq("username", u).maybeSingle()).data?.id;
const menu = (p) => p.evaluate("[...document.querySelectorAll('nav[aria-label=\"القائمة الرئيسية\"] a')].map(a => a.innerText.trim())");

// clean leftovers from a previous run
async function removeTestUser() {
  const id = await idOf("e2e.test1");
  if (id) await service.auth.admin.deleteUser(id);
}
await removeTestUser();

const admin = await launch({ width: 1366, height: 900 });
const other = await launch({ width: 1366, height: 900 });

try {
  console.log("1. Signed out");
  await other.goto("/users");
  ok((await other.url()).startsWith("/login?next=%2Fusers"), "/users redirects to /login with next", await other.url());
  await other.fill("username", "driver");
  await other.fill("password", "wrong-password");
  await other.click("دخول", "button");
  ok(await other.waitForText("اسم المستخدم أو كلمة المرور غير صحيحة"), "wrong password shows the generic Arabic error");

  console.log("2. Driver");
  await other.login("driver");
  ok((await other.url()) === "/home", "driver lands on شاشتي", await other.url());
  const dm = await menu(other);
  ok(dm.includes("شاشتي") && dm.includes("عهدتي") && dm.includes("بلاغ سريع") && !dm.includes("المستخدمون"), "driver menu is limited", dm.join("،"));
  await other.goto("/users");
  ok((await other.url()) === "/no-access" && (await other.text()).includes("لا تملك صلاحية"), "driver gets no-access on /users");
  await other.goto("/warehouse/receive");
  ok((await other.url()) === "/no-access", "driver gets no-access on a hidden screen");
  await other.goto("/nope-xyz");
  ok((await other.text()).includes("404") || (await other.text()).includes("غير موجودة"), "unknown path is 404");

  console.log("3. Driver changes own password");
  await other.goto("/account");
  await other.fill("pw-current", "Demo-2026!");
  await other.fill("pw-next", "Driver-New-1");
  await other.fill("pw-confirm", "Driver-New-1");
  await other.click("حفظ كلمة المرور", "button");
  ok(await other.waitForText("تم تغيير كلمة المرور ✓"), "password changed toast");
  await other.logout();
  await other.login("driver", "Driver-New-1");
  ok((await other.url()) === "/home", "driver logs in with the new password");
  await other.logout();

  console.log("4. Admin");
  await admin.login("admin");
  ok((await admin.url()) === "/dashboard", "admin lands on اللوحة", await admin.url());
  const am = await menu(admin);
  ok(
    JSON.stringify(am) === JSON.stringify(["تقييمات الشقق", "تقييمات الصيانة", "طلبات صيانة الزبائن", "رابط البوابة", "اللوحة", "المستخدمون", "الأدوار", "الإعدادات", "الرصيد الافتتاحي", "سجل التعديلات", "السجل (History)"]),
    "admin main menu = الزبائن + management screens",
    am.join("،"),
  );
  await admin.click("المزيد", "nav[aria-label='القائمة الرئيسية'] button");
  const tiles = await admin.evaluate("[...document.querySelectorAll('nav[aria-label=\"المزيد\"] a')].map(a => a.innerText.trim())");
  ok(tiles.length === 25 && tiles.includes("استلام بضاعة") && tiles.includes("شاشتي"), `المزيد panel has the 25 operational screens (${tiles.length})`);
  await admin.press("Escape");
  await admin.goto("/users");
  ok((await admin.text()).includes("مدير النظام") && (await admin.text()).includes("محمود"), "users list loads");
  await admin.fill("بحث", "أحمد");
  await sleep(300);
  const rows = await admin.evaluate("document.querySelectorAll('tbody tr').length");
  ok(rows === 1, `search "أحمد" → 1 row (${rows})`);

  console.log("5. Create user");
  await admin.goto("/users/new");
  await admin.fill("fullName", "مستخدم اختبار");
  await admin.fill("username", "e2e.test1");
  await admin.fill("password", "Test-Pass-123");
  await admin.clickExpr("[...document.querySelectorAll('[role=combobox]')].find(b => b.innerText.includes('اختر الدور'))");
  await admin.click("سائق", "[role=option]");
  await admin.click("إنشاء الحساب", "button");
  ok(await admin.waitForText("تم إنشاء حساب مستخدم اختبار"), "account created card");
  const testId = await idOf("e2e.test1");
  ok(!!testId, "user exists in DB");
  const testRole = (await service.from("users").select("role:roles(key)").eq("id", testId).single()).data?.role?.key;
  ok(testRole === "driver", `created with role driver (${testRole})`);
  await other.login("e2e.test1", "Test-Pass-123");
  ok((await other.url()) === "/home", "new user can log in");

  console.log("6. Screens override");
  await admin.goto(`/users/${testId}?tab=screens`);
  await admin.clickExpr("document.querySelector('[aria-label=\"المستودع: تشغيل أو إيقاف المجموعة كاملة\"]')");
  await admin.click("حفظ", "button");
  ok(await admin.waitForText("تم حفظ الواجهات ✓"), "screens saved");
  await other.goto("/home");
  ok((await menu(other)).includes("استلام بضاعة"), "test user's menu now has المستودع screens");
  await other.goto("/warehouse/receive");
  ok((await other.url()) === "/warehouse/receive", "and can open استلام بضاعة");

  console.log("7. Role default change keeps the personal override");
  const driverRole = (await service.from("roles").select("id").eq("key", "driver").single()).data.id;
  await admin.goto(`/roles/${driverRole}`);
  await admin.click("التقييم");
  await admin.clickExpr("[...document.querySelectorAll('label')].find(l => l.innerText.trim() === 'تقييمي')");
  await admin.click("حفظ", "button");
  ok(await admin.waitForText("تم حفظ دور سائق ✓"), "role saved");
  await other.goto("/home");
  const tm = await menu(other);
  ok(!tm.includes("تقييمي") && tm.includes("استلام بضاعة"), "test user lost تقييمي but kept المستودع override", tm.join("،"));
  // put it back
  await admin.clickExpr("[...document.querySelectorAll('label')].find(l => l.innerText.trim() === 'تقييمي')");
  await admin.click("حفظ", "button");
  await admin.waitForText("تم حفظ دور سائق ✓");

  console.log("8. Bulk edit");
  await admin.goto("/users");
  await admin.clickExpr("document.querySelector('[aria-label=\"تحديد مستخدم اختبار\"]')");
  await admin.clickExpr("document.querySelector('[aria-label=\"تحديد محمود\"]')");
  await admin.click("تعديل جماعي (2)", "button");
  await admin.clickExpr("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.startsWith('البلاغات'))");
  await admin.clickExpr("[...document.querySelector('[role=dialog] [aria-label=\"بلاغ سريع\"]').querySelectorAll('button')].find(b => b.innerText === 'إخفاء')");
  await admin.click("تطبيق على 2 مستخدمين", "button");
  ok(await admin.waitForText("تم التطبيق على 2 مستخدمين ✓"), "bulk applied");
  await other.goto("/home");
  ok(!(await menu(other)).includes("بلاغ سريع"), "بلاغ سريع hidden for the test user");

  console.log("9. Lockout");
  const locker = await launch({ width: 1366, height: 900 });
  for (let i = 0; i < 10; i++) {
    await locker.goto("/login");
    await locker.fill("username", "special");
    await locker.fill("password", "bad-" + i);
    await locker.click("دخول", "button");
    await locker.waitForText("غير صحيحة", 5000);
  }
  ok((await locker.text()).includes("الحساب مقفل مؤقتاً"), "10th wrong password locks the account");
  await locker.goto("/login");
  await locker.fill("username", "special");
  await locker.fill("password", "Demo-2026!");
  await locker.click("دخول", "button");
  ok(await locker.waitForText("الحساب مقفل مؤقتاً"), "even the right password is refused while locked");
  await admin.goto(`/users/${await idOf("special")}`);
  await admin.click("فتح القفل", "button");
  ok(await admin.waitForText("تم فتح قفل حساب نور ✓"), "admin unlocks");
  await locker.login("special");
  ok((await locker.url()) === "/home", "special can log in after unlock");
  locker.close();

  console.log("10. Deactivate kicks the session");
  await admin.goto(`/users/${testId}`);
  await admin.click("إيقاف الحساب", "button");
  await admin.clickExpr("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText === 'إيقاف الحساب')");
  ok(await admin.waitForText("تم إيقاف حساب مستخدم اختبار ✓"), "deactivated");
  await other.goto("/home");
  ok((await other.url()).startsWith("/login"), "deactivated user's open session is thrown out", await other.url());
  await other.fill("username", "e2e.test1");
  await other.fill("password", "Test-Pass-123");
  await other.click("دخول", "button");
  ok(await other.waitForText("الحساب موقوف"), "and cannot log in again");

  console.log("11. Last admin");
  await admin.goto(`/users/${await idOf("admin2")}`);
  await admin.click("إيقاف الحساب", "button");
  await admin.clickExpr("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText === 'إيقاف الحساب')");
  ok(await admin.waitForText("تم إيقاف حساب أدمن ثاني ✓"), "admin2 deactivated");
  await admin.goto(`/users/${await idOf("admin")}`);
  await admin.click("إيقاف الحساب", "button");
  await admin.clickExpr("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText === 'إيقاف الحساب')");
  ok(await admin.waitForText("لا يمكن إيقاف آخر أدمن نشط"), "last admin refused with Arabic message");
  await admin.press("Escape");
  await admin.goto(`/users/${await idOf("admin2")}`);
  await admin.click("تفعيل الحساب", "button");
  ok(await admin.waitForText("تم تفعيل حساب أدمن ثاني ✓"), "admin2 re-activated");

  console.log("12. Admin hides a screen from his own menu");
  await admin.goto(`/users/${await idOf("admin")}?tab=screens`);
  await admin.clickExpr("[...document.querySelectorAll('button[aria-expanded]')].find(b => b.innerText.includes('الإدارة'))");
  await admin.clickExpr("[...document.querySelectorAll('label')].find(l => l.innerText.trim() === 'اللوحة')");
  await admin.click("حفظ", "button");
  await admin.waitForText("تم حفظ الواجهات ✓");
  await admin.goto("/users");
  ok(!(await menu(admin)).includes("اللوحة"), "اللوحة gone from admin menu");
  await admin.goto("/dashboard");
  ok((await admin.url()) === "/dashboard", "but /dashboard still opens");
  await admin.goto(`/users/${await idOf("admin")}?tab=screens`);
  await admin.click("إرجاع كل شيء لإعدادات الدور", "button");
  await admin.waitForText("تم إرجاع الواجهات لإعدادات الدور ✓");

  console.log("13. Settings + audit revert");
  await admin.goto("/settings?tab=incidents");
  await admin.clickExpr("document.getElementById('صورة-بلاغ-التلف-إلزامية')");
  await admin.click("حفظ", "button");
  ok(await admin.waitForText("تم حفظ إعدادات البلاغات ✓"), "setting saved");
  ok((await service.from("settings").select("value").eq("key", "incidents").single()).data.value.photo_required === false, "DB value changed");
  await admin.goto("/audit");
  ok(await admin.waitForText("تعديل الإعدادات: البلاغات"), "audit shows the change");
  await admin.clickExpr("[...document.querySelectorAll('tbody tr')].find(r => r.innerText.includes('تعديل الإعدادات: البلاغات'))");
  await admin.click("تراجع", "button");
  await admin.fill("confirm-reason", "اختبار التراجع");
  await admin.click("تراجع عن التعديل", "button");
  ok(await admin.waitForText("تم التراجع عن التعديل ✓"), "revert toast");
  ok((await service.from("settings").select("value").eq("key", "incidents").single()).data.value.photo_required === true, "value restored");

  console.log("14. Placement override (keeper: المواد? no — شاشتي to المزيد)");
  const keeperId = await idOf("keeper");
  await admin.goto(`/users/${keeperId}?tab=screens`);
  await admin.clickExpr("[...document.querySelectorAll('[role=radiogroup][aria-label=\"مكان ظهور شاشتي\"] button')].find(b => b.innerText === 'المزيد')");
  await admin.click("حفظ", "button");
  ok(await admin.waitForText("تم حفظ الواجهات ✓"), "placement saved");
  const kp = (await service.from("user_screens").select("placement").eq("user_id", keeperId).eq("screen_key", "tasks.mine").maybeSingle()).data;
  ok(kp?.placement === "more", "DB has the override (placement=more)", JSON.stringify(kp));
  await other.logout();
  await other.login("keeper");
  ok(!(await menu(other)).includes("شاشتي"), "keeper's main menu no longer has شاشتي");
  await admin.goto(`/users/${keeperId}?tab=screens`);
  await admin.click("إرجاع كل شيء لإعدادات الدور", "button");
  await admin.waitForText("تم إرجاع الواجهات لإعدادات الدور ✓");

  console.log("15. Dashboard");
  // V3: the default dashboard shows 4 numbers + "needs action" only. This suite checks the section cards, so these two users get a
  // saved layout that shows everything (removed again below); the V3 default itself is checked in e2e-v3r1.
  const showAll = { order: [], hidden: [], collapsed: [], bottom: [] };
  for (const u of ["admin", "mgr.warehouse"]) await service.from("user_prefs").upsert({ user_id: await idOf(u), dashboard: showAll, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  await admin.goto("/dashboard");
  const cards = await admin.evaluate("document.querySelectorAll('main section[aria-labelledby^=card-]').length");
  const soon = await admin.evaluate("[...document.querySelectorAll('main section[aria-labelledby^=card-]')].filter(s => s.innerText.includes('قريباً')).length");
  // Phase 1 fills اللوحة/النشاط; Phase 2 fills المشاريع والشقق، المواد والأرصدة، العدة
  ok(cards === 11 && soon === 0, `11 cards, none coming soon (${cards}/${soon})`);
  ok(await admin.waitForText("مباشر", 15000), "Realtime connected");
  // a change by a real user (system changes are hidden from the activity card)
  const a2 = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await a2.auth.signInWithPassword({ email: "admin2@ops.internal", password: "Demo-2026!" });
  const probe = `قسم مباشر ${Date.now() % 100000}`;
  await sleep(1500);
  await a2.from("departments").insert({ name: probe });
  ok(await admin.waitForText(`إنشاء القسم ${probe}`, 15000), "a change appears on the dashboard without reload");
  await a2.from("departments").delete().eq("name", probe);

  console.log("16. Users by hierarchy");
  await admin.goto("/users");
  const heads = await admin.evaluate("[...document.querySelectorAll('main h2[id^=level-]')].map(h => h.innerText.replace(/\\s+/g,' ').trim())");
  ok(JSON.stringify(heads) === JSON.stringify(["الإدارة 2", "المدراء 6", "الموظفون 16"]), "levels: الإدارة 2 / المدراء 6 / الموظفون 16 (15 + e2e.test1)", heads.join("|"));
  await admin.click("شجرة", "[role=radio]");
  await sleep(300);
  ok((await admin.url()).includes("view=tree"), "tree view in the URL");
  const path = await admin.evaluate("(() => { const a = [...document.querySelectorAll('main li')].find(l => l.querySelector(':scope > div a')?.innerText.startsWith('يوسف')); const out=[]; let el=a; while(el){ const n=el.querySelector(':scope > div a span'); if(n) out.unshift(n.innerText); el=el.parentElement?.closest('li'); } return out; })()");
  ok(JSON.stringify(path) === JSON.stringify(["مدير النظام", "خالد (مستودعات)", "يوسف"]), "keeper sits under خالد under مدير النظام", path.join(" > "));
  await admin.fill("بحث", "عمر");
  await sleep(400);
  const vis = await admin.evaluate("[...document.querySelectorAll('main li > div a span:first-child')].map(s => s.innerText)");
  ok(JSON.stringify(vis) === JSON.stringify(["مدير النظام", "سامر (صيانة)", "عمر"]), "search shows the chain to عمر", vis.join(" > "));

  console.log("17. Manager scope");
  await other.logout();
  await other.login("mgr.warehouse");
  const mm = await menu(other);
  ok(mm.includes("استلام بضاعة") && !mm.includes("المستخدمون") && !mm.includes("الإعدادات") && !mm.includes("العدة"), "manager menu: his screens, العدة in المزيد", mm.join("،"));
  await other.goto("/dashboard");
  const mc = await other.evaluate("[...document.querySelectorAll('main section[aria-labelledby^=card-] h2')].map(h => h.innerText)");
  ok(!mc.includes("النشاط والحسابات") && mc.includes("المستودع") && !mc.includes("الصيانة"), "manager dashboard: his sections only", mc.join("،"));
} catch (e) {
  failed++;
  console.log("  ✗ crashed:", e.message);
} finally {
  for (const u of ["admin", "mgr.warehouse"]) await service.from("user_prefs").update({ dashboard: {} }).eq("user_id", await idOf(u));
  admin.close();
  other.close();
  await removeTestUser();
}

console.log(failed ? `\n${failed} e2e check(s) FAILED` : "\nAll Phase 1 e2e checks passed ✓");
await cleanupDb({ emptyLedger: false });
process.exit(failed ? 1 : 0);
