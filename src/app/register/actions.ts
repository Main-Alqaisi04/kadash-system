"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { authPassword, hashSecret, newAuthEmail } from "@/lib/identity";
import { normalizeUsername, passwordProblem, usernameProblem } from "@/lib/password";
import { clientHashes, passesBotCheck } from "@/lib/portal";

export type RegisterState = {
  done?: boolean;
  error?: string;
  fields?: { fullName?: string; username?: string; password?: string };
  values?: { fullName: string; username: string; phone: string };
};

const BAN_FOREVER = "876000h";

/**
 * Public registration of a new employee. Supabase's own sign-up stays disabled: this action (service key) creates a
 * BANNED auth account plus a pending users row, rate-limited per address, with the portal's bot check.
 * The admin approves it from «طلبات التسجيل».
 */
export async function registerAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  const fullName = String(form.get("fullName") ?? "").trim();
  const username = normalizeUsername(String(form.get("username") ?? ""));
  const password = String(form.get("password") ?? "");
  const phone = String(form.get("phone") ?? "").trim().slice(0, 30);
  const values = { fullName, username, phone };

  if (!(await passesBotCheck(form))) return { error: "تعذّر إرسال الطلب. أعد المحاولة بعد قليل.", values };
  const fields: NonNullable<RegisterState["fields"]> = {};
  if (fullName.length < 2 || fullName.length > 80) fields.fullName = "اكتب اسمك الكامل";
  const uErr = usernameProblem(username);
  if (uErr) fields.username = uErr;
  const pErr = passwordProblem(password);
  if (pErr) fields.password = pErr;
  if (Object.keys(fields).length) return { fields, values };

  const admin = createAdminClient();
  const { ip } = await clientHashes();
  const allowed = await admin.rpc("signup_allowed", { p_key: ip });
  if (allowed.error || allowed.data !== true) return { error: "محاولات كثيرة. حاول بعد ساعة.", values };

  const { data: taken } = await admin.from("users").select("id").eq("username", username).maybeSingle();
  if (taken) return { fields: { username: "اسم المستخدم مستخدم من قبل. اختر اسماً آخر." }, values };

  const authEmail = newAuthEmail();
  const created = await admin.auth.admin.createUser({ email: authEmail, password: authPassword(password), email_confirm: true, ban_duration: BAN_FOREVER });
  if (created.error || !created.data.user) return { error: "تعذّر إرسال الطلب. أعد المحاولة بعد قليل.", values };

  const reg = await admin.rpc("create_registration", { p_id: created.data.user.id, p_username: username, p_full_name: fullName, p_phone: phone, p_auth_email: authEmail, p_secret: hashSecret(password) });
  if (reg.error) {
    await admin.auth.admin.deleteUser(created.data.user.id).catch(() => {});
    const dup = reg.error.code === "23505";
    return dup ? { fields: { username: "اسم المستخدم مستخدم من قبل. اختر اسماً آخر." }, values } : { error: "تعذّر إرسال الطلب. أعد المحاولة بعد قليل.", values };
  }
  return { done: true };
}
