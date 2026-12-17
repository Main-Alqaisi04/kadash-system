"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { authEmailOf, authPassword, verifySecret } from "@/lib/identity";
import { normalizeUsername } from "@/lib/password";
import { formatTime } from "@/lib/format";

export type LoginState = {
  error?: string;
  fields?: { username?: string; password?: string };
  username?: string;
};

const GENERIC = "اسم المستخدم أو كلمة المرور غير صحيحة";

function lockedMessage(until: string) {
  return `الحساب مقفل مؤقتاً بعد 10 محاولات خاطئة. حاول بعد ${formatTime(until)} أو اطلب من الأدمن فتحه.`;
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
    if (!verifySecret(password, (secret as string | null) ?? null)) return { error: GENERIC, username };
    return { error: row.status === "pending" ? "طلبك بانتظار موافقة الإدارة. سنفتح حسابك بعد المراجعة." : "تم رفض طلب التسجيل. تواصل مع الإدارة.", username };
  }
  if (!row.is_active) return { error: "الحساب موقوف. تواصل مع الأدمن.", username };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: authEmailOf({ username, auth_email: row.auth_email }), password: authPassword(password) });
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
