// Round 2 · self-registration: the public form (Arabic username, password with no rules), the pending login message,
// the admin's list + approval with roles / manager / department / project / warehouse, rejection, the rate limit,
// and the admin password rule (8+). Needs the app on :3000 and `npm run seed`. Removes everything it creates.
import { createClient } from "@supabase/supabase-js";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let failed = 0;
const ok = (c, l, x = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : " " + x}`); if (!c) failed++; };
const row = async (u) => (await service.from("users").select("*").eq("username", u).maybeSingle()).data;
const NAMES = ["أبو علي ٢", "سعيد جديد"];
async function wipe() {
  for (const u of NAMES) { const r = await row(u); if (r) await service.auth.admin.deleteUser(r.id); }
  await service.from("signup_attempts").delete().neq("key", "");
  await service.from("notifications").delete().eq("kind", "registration");
}
await wipe();

const guest = await launch({ width: 360, height: 780 });
const admin = await launch({ width: 1366, height: 900 });
const worker = await launch({ width: 360, height: 780 });
async function register(p, name, user, pass, phone) {
  await p.goto("/register");
  await sleep(2800); // the bot check wants the form open for a moment
  await p.fill("fullName", name);
  await p.fill("username", user);
  await p.fill("password", pass);
  if (phone) await p.fill("phone", phone);
  await p.click("إرسال الطلب", "button");
}
try {
  console.log("1. The public form");
  await guest.goto("/login");
  ok((await guest.text()).includes("تسجيل موظف جديد"), "the login page has the registration button");
  await register(guest, "أبو علي الجديد", NAMES[0], "1", "0790000000");
  ok(await guest.waitForText("تم استلام طلبك"), "the request is received (Arabic username, 1-character password)");
  const r1 = await row(NAMES[0]);
  ok(r1?.status === "pending" && r1.role_id === null && r1.is_active === false, "stored as pending, no role, not active");
  ok(!!r1?.auth_email && /^[a-z0-9@._-]+$/.test(r1.auth_email), "the auth identity is a safe internal email, never Arabic", r1?.auth_email);
  const au = (await service.auth.admin.getUserById(r1.id)).data.user;
  ok(!!au?.banned_until, "the auth account is banned until approved");
  const notes = (await service.from("notifications").select("id").eq("kind", "registration")).data ?? [];
  ok(notes.length >= 1, "the admins were notified");
  await register(guest, "اسم", NAMES[0], "x");
  ok(await guest.waitForText("اسم المستخدم مستخدم من قبل"), "a taken username is refused with a clear message");
  const early = await launch({ width: 360, height: 780 });
  await early.goto("/register");
  await early.fill("fullName", "عجول"); await early.fill("username", "عجول-بوت"); await early.fill("password", "x");
  await early.click("إرسال الطلب", "button");
  await sleep(1500);
  ok(!(await row("عجول-بوت")) && (await early.text()).includes("تعذّر"), "a form sent in under 2.5 seconds is refused (bot check)");
  early.close();

  console.log("2. Waiting login");
  await worker.goto("/login");
  await worker.fill("username", NAMES[0]);
  await worker.fill("password", "1");
  await worker.click("دخول", "button");
  ok(await worker.waitForText("طلبك بانتظار موافقة الإدارة"), "the right password shows only the waiting message");
  await worker.fill("password", "wrong");
  await worker.click("دخول", "button");
  const generic = await worker.waitForText("غير صحيحة", 8000);
  ok(generic && !(await worker.text()).includes("بانتظار موافقة"), "a wrong password gets the generic error (no hint the request exists)");
  ok((await worker.url()).startsWith("/login"), "still on the login page");

  console.log("3. Admin: list and approve");
  await admin.login("admin");
  await admin.goto("/registrations");
  ok((await admin.text()).includes("أبو علي الجديد") && (await admin.text()).includes("0790000000"), "the request is listed with name and phone");
  await admin.goto("/dashboard");
  ok((await admin.text()).includes("طلبات تسجيل"), "the dashboard shows the registration requests");
  await admin.goto("/registrations");
  await admin.click("موافقة", "button");
  await admin.click("سائق", "button[aria-pressed]");
  await admin.click("أمين مستودع", "button[aria-pressed]");
  await admin.click("بركة 24", "button[aria-pressed]");
  await admin.click("موافقة وفتح الحساب", "button");
  ok(await admin.waitForText("تمت الموافقة على"), "approved with a success toast");
  const a1 = await row(NAMES[0]);
  ok(a1.status === "active" && a1.is_active === true && a1.role_id !== null, "now active with a role");
  const roles = (await service.from("user_roles").select("role_id").eq("user_id", a1.id)).data ?? [];
  const links = (await service.from("user_projects").select("project_id").eq("user_id", a1.id)).data ?? [];
  ok(roles.length === 2 && links.length === 1, "two roles and one project were set in the same screen", `${roles.length}/${links.length}`);
  await worker.login(NAMES[0], "1");
  ok((await worker.url()) !== "/login", "he signs in with the Arabic username and the 1-character password");
  ok(!(await row("عجول-بوت")), "(no stray registrations)");

  console.log("4. Reject");
  await register(guest, "سعيد الجديد", NAMES[1], "pass");
  ok(await guest.waitForText("تم استلام طلبك"), "second request");
  await admin.goto("/registrations");
  await admin.click("رفض", "button");
  await admin.fill("السبب (اختياري)", "ليس موظفاً").catch(() => {});
  await admin.click("رفض الطلب", "button");
  ok(await admin.waitForText("تم رفض طلب"), "rejected with a toast");
  ok((await row(NAMES[1])).status === "rejected", "stored as rejected");
  await worker.logout();
  await worker.goto("/login");
  await worker.fill("username", NAMES[1]);
  await worker.fill("password", "pass");
  await worker.click("دخول", "button");
  ok(await worker.waitForText("تم رفض طلب التسجيل"), "the rejected person is told so");

  console.log("5. Rate limit and admin password rule");
  await service.from("signup_attempts").delete().neq("key", "");
  const results = [];
  for (let i = 0; i < 31; i++) results.push((await service.rpc("signup_allowed", { p_key: "test-key" })).data);
  ok(results.slice(0, 30).every(Boolean) && results[30] === false, "30 registrations an hour from one shared office address pass, the 31st is refused");
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  ok(!!(await anon.rpc("create_registration", { p_id: a1.id, p_username: "x", p_full_name: "xx", p_phone: "", p_auth_email: "a@b.c", p_secret: "x" })).error, "the public key cannot create registrations directly");
  ok(!!(await anon.rpc("registration_secret", { p_user: a1.id })).error && ((await anon.from("registration_secrets").select("user_id")).data ?? []).length === 0, "the password verifier is unreachable with the public key");
  ok(!!(await anon.rpc("approve_registration", { p_user: a1.id, p_roles: [], p_managers: [], p_departments: [], p_projects: [], p_warehouses: [] })).error, "nor approve them");
  await admin.goto("/users/new");
  await admin.fill("fullName", "أدمن اختبار");
  await admin.fill("username", "e2e.admin");
  await admin.fill("password", "short");
  await admin.click("أدمن", "button[aria-pressed]");
  await admin.click("إنشاء الحساب", "button");
  ok(await admin.waitForText("كلمة مرور الأدمن 8 أحرف على الأقل"), "an admin account with a short password gets the clear Arabic message");
  ok(!(await row("e2e.admin")), "…and is not created");
  await admin.fill("fullName", "موظف اختبار");
  await admin.fill("username", "e2e.worker");
  await admin.fill("password", "1");
  await admin.click("أدمن", "button[aria-pressed]"); // off
  await admin.click("سائق", "button[aria-pressed]");
  await admin.click("إنشاء الحساب", "button");
  ok(await admin.waitForText("تم إنشاء حساب موظف اختبار"), "a normal employee may have a 1-character password");
  const w = await row("e2e.worker");
  if (w) await service.auth.admin.deleteUser(w.id);
} catch (e) {
  ok(false, "crashed: " + e.message);
} finally {
  for (const p of [guest, admin, worker]) p.close();
  await wipe();
  const w = await row("e2e.worker"); if (w) await service.auth.admin.deleteUser(w.id);
  await cleanupDb();
}
console.log(failed ? `\n${failed} e2e check(s) FAILED` : "\nAll registration checks passed ✓");
process.exit(failed ? 1 : 0);
