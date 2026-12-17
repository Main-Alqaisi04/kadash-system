// Round 2 · admin security: an admin is locked after 5 wrong tries (a normal user after 10), the message is clear,
// the admin unlocks, a trusted login works again; the email code stays off (no keys) and never blocks the login.
// Needs the app on :3000 and `npm run seed`.
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let failed = 0;
const ok = (c, l, x = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : " " + x}`); if (!c) failed++; };
const lock = async (u) => (await service.from("users").select("failed_login_count, locked_until").eq("username", u).single()).data;
await service.from("users").update({ failed_login_count: 0, locked_until: null }).in("username", ["admin2", "driver"]);

async function tryLogin(page, user, pass) {
  await page.goto("/login");
  await page.fill("username", user);
  await page.fill("password", pass);
  await page.click("دخول", "button");
  await sleep(1500);
}
const guest = await launch({ width: 360, height: 780 });
const admin = await launch({ width: 1366, height: 900 });
try {
  console.log("1. Admin lock after 5 wrong tries");
  for (let i = 0; i < 4; i++) await tryLogin(guest, "admin2", "wrong-" + i);
  ok((await lock("admin2")).failed_login_count === 4 && !(await lock("admin2")).locked_until, "4 wrong tries do not lock");
  await tryLogin(guest, "admin2", "wrong-5");
  ok(!!(await lock("admin2")).locked_until, "the 5th locks the admin");
  ok((await guest.text()).includes("الحساب مقفل مؤقتاً"), "the page says the account is locked");
  await tryLogin(guest, "admin2", "Demo-2026!");
  ok((await guest.text()).includes("الحساب مقفل مؤقتاً"), "even the right password is refused while locked");

  console.log("2. A normal user still has 10");
  for (let i = 0; i < 6; i++) await tryLogin(guest, "driver", "wrong-" + i);
  ok(!(await lock("driver")).locked_until, "6 wrong tries do not lock a normal user");

  console.log("3. The admin unlocks");
  await admin.login("admin");
  const id = (await service.from("users").select("id").eq("username", "admin2").single()).data.id;
  await admin.goto(`/users/${id}`);
  await admin.click("فتح القفل", "button");
  ok(await admin.waitForText("تم فتح قفل"), "unlock toast");
  ok(!(await lock("admin2")).locked_until, "the lock is gone in the database");
  await tryLogin(guest, "admin2", "Demo-2026!");
  await sleep(1500);
  ok(!(await guest.evaluate("location.pathname")).startsWith("/login"), "the unlocked admin signs in");

  console.log("4. The email code is off by default and does not get in the way");
  const sec = (await service.from("settings").select("value").eq("key", "admin_security").single()).data.value;
  ok(sec.email_code === false, "switched off");
  await admin.goto("/settings?tab=security");
  ok(await admin.waitForText("رمز على البريد عند الدخول من جهاز جديد"), "the security tab shows it");
  ok((await admin.text()).includes("خدمة البريد غير مضبوطة"), "it says the mail service is not configured");
} catch (e) {
  failed++;
  console.log("  ✗ crashed:", e.message);
} finally {
  guest.close(); admin.close();
  await service.from("users").update({ failed_login_count: 0, locked_until: null }).in("username", ["admin2", "driver"]);
  await cleanupDb();
}
console.log(failed ? `\n${failed} security e2e check(s) FAILED` : "\nAll Round 2 security checks passed ✓");
process.exit(failed ? 1 : 0);
