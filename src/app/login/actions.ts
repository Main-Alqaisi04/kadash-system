"use server";

import { redirect } from "next/navigation";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { codeIsRight, codeTarget, deviceIsTrusted, maskEmail, sendLoginCode, trustThisDevice } from "@/lib/admin-security";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { authEmailOf, authPassword, verifySecret } from "@/lib/identity";
import { normalizeUsername } from "@/lib/password";
import { formatTime } from "@/lib/format";

export type LoginState = {
  error?: string;
  fields?: { username?: string; password?: string };
  username?: string;
  /** an admin on a new device: a code was emailed, ask for it (the form keeps username and password) */
  needCode?: { to: string };
};

const GENERIC = "اسم المستخدم أو كلمة المرور غير صحيحة";

function lockedMessage(until: string) {
  return `الحساب مقفل مؤقتاً بعد محاولات خاطئة متكررة. حاول بعد ${formatTime(until)} أو اطلب من الأدمن فتحه.`;
}

/** Only allow relative in-app paths after login. */
function safeNext(next: string) {
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : "/";
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? "/"));

  const fields: LoginState["fields"] = {};
  if (!username) fields.username = "اكتب اسم المستخدم";
  if (!password) fields.password = "اكتب كلمة المرور";
  if (fields.username || fields.password) return { fields, username };

  const admin = createAdminClient();
  const { data: pre } = await admin.rpc("login_precheck", { p_username: username });
  const row = (pre as { user_id: string; is_active: boolean; locked_until: string | null; auth_email: string | null; status: string }[] | null)?.[0];
  if (!row) return { error: GENERIC, username };

  if (row.locked_until) return { error: lockedMessage(row.locked_until), username };
  // a waiting or rejected registration is banned at the auth service (it cannot tell a wrong password): check our own hash
  if (row.status !== "active") {
    const { data: secret } = await admin.rpc("registration_secret", { p_user: row.user_id });
    if (!verifySecret(password, (secret as string | null) ?? null)) {
      // guesses against a waiting account count and lock like any other
      const { data: lockedUntil } = await admin.rpc("register_failed_login", { p_username: username });
      return { error: lockedUntil ? lockedMessage(lockedUntil as string) : GENERIC, username };
    }
    return { error: row.status === "pending" ? "طلبك بانتظار موافقة الإدارة. سنفتح حسابك بعد المراجعة." : "تم رفض طلب التسجيل. تواصل مع الإدارة.", username };
  }
  if (!row.is_active) return { error: "الحساب موقوف. تواصل مع الأدمن.", username };

  const email = authEmailOf({ username, auth_email: row.auth_email });
  const credentials = { email, password: authPassword(password) };

  // An admin on a device we do not know: check the password on a throwaway client first (no cookies), then the emailed code.
  const target = await codeTarget(admin, row.user_id);
  if (target && !(await deviceIsTrusted(admin, row.user_id))) {
    const probe = createPlainClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: ok, error: bad } = await probe.auth.signInWithPassword(credentials);
    if (bad || !ok.session) {
      const { data: lockedUntil } = await admin.rpc("register_failed_login", { p_username: username });
      return { error: lockedUntil ? lockedMessage(lockedUntil as string) : GENERIC, username };
    }
    await probe.auth.signOut({ scope: "local" });
    const mailTo = target.email;
    if (!mailTo) return { error: "حسابك يحتاج بريداً إلكترونياً لرمز الدخول من جهاز جديد. ادخل من جهاز موثوق أو اطلب من أدمن آخر حفظ بريدك.", username };
    const code = String(formData.get("code") ?? "").replace(/\s/g, "");
    if (!code) {
      const sent = await sendLoginCode(admin, row.user_id, mailTo);
      return sent.ok ? { needCode: { to: maskEmail(mailTo) }, username } : { error: sent.error, username };
    }
    if (!(await codeIsRight(admin, row.user_id, code))) {
      // wrong codes count like wrong passwords, so guessing codes locks the account too
      const { data: lockedUntil } = await admin.rpc("register_failed_login", { p_username: username });
      if (lockedUntil) return { error: lockedMessage(lockedUntil as string), username };
      return { needCode: { to: maskEmail(mailTo) }, error: "الرمز غير صحيح أو منتهي. اطلب رمزاً جديداً.", username };
    }
    const ua = (await headers()).get("user-agent") ?? "";
    await trustThisDevice(admin, row.user_id, ua);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(credentials);
  if (error || !data.user) {
    if (row) {
      const { data: lockedUntil } = await admin.rpc("register_failed_login", { p_username: username });
      if (lockedUntil) return { error: lockedMessage(lockedUntil as string), username };
    }
    return { error: GENERIC, username };
  }

  await admin.rpc("register_login_success", { p_user: data.user.id });
  redirect(next);
}
