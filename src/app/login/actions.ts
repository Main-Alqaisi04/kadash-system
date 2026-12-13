"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { usernameToEmail } from "@/lib/auth";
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
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? "/"));

  const fields: LoginState["fields"] = {};
  if (!username) fields.username = "اكتب اسم المستخدم";
  if (!password) fields.password = "اكتب كلمة المرور";
  if (fields.username || fields.password) return { fields, username };
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return { error: GENERIC, username };

  const admin = createAdminClient();
  const { data: pre } = await admin.rpc("login_precheck", { p_username: username });
  const row = (pre as { user_id: string; is_active: boolean; locked_until: string | null }[] | null)?.[0];

  if (row?.locked_until) return { error: lockedMessage(row.locked_until), username };
  if (row && !row.is_active) return { error: "الحساب موقوف. تواصل مع الأدمن.", username };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });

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
