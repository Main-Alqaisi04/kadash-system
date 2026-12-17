"use server";

import { adminAction, check, ActionError, type ActionResult } from "@/lib/actions";
import { getAdminSecurity } from "@/lib/admin-security";
import { mailConfigured, sendMail } from "@/lib/mail";
import { createAdminClient } from "@/lib/supabase/admin";

/** Sends a test email to the signed-in admin's own saved address. The switch can only be turned on after this worked. */
export async function sendTestMailAction(): Promise<ActionResult> {
  return adminAction(async ({ supabase, user }) => {
    if (!mailConfigured()) throw new ActionError("خدمة البريد غير مضبوطة. أضف RESEND_API_KEY و MAIL_FROM في .env.local وفي Vercel ثم أعد التشغيل.");
    const { data } = check(await supabase.from("users").select("contact_email").eq("id", user.id).single());
    if (!data?.contact_email) throw new ActionError("احفظ بريدك أولاً: المستخدمون ← حسابك ← الحساب ← البريد الإلكتروني.");
    const sent = await sendMail(data.contact_email, "تجربة البريد", "وصلت هذه الرسالة: خدمة البريد تعمل.");
    if (!sent.ok) throw new ActionError(sent.error);
    const sec = await getAdminSecurity(createAdminClient());
    check(await supabase.from("settings").update({ value: { ...sec, tested_at: new Date().toISOString() } }).eq("key", "admin_security"));
  });
}

/** Turns «رمز على البريد عند الدخول من جهاز جديد» on or off. On needs: mail keys, a successful test, and your own saved address. */
export async function setEmailCodeAction(enabled: boolean): Promise<ActionResult> {
  return adminAction(async ({ supabase, user }) => {
    const sec = await getAdminSecurity(createAdminClient());
    if (enabled) {
      if (!mailConfigured()) throw new ActionError("خدمة البريد غير مضبوطة بعد.");
      if (!sec.tested_at) throw new ActionError("أرسل رسالة تجربة ناجحة أولاً.");
      const { data } = check(await supabase.from("users").select("contact_email").eq("id", user.id).single());
      if (!data?.contact_email) throw new ActionError("احفظ بريدك أولاً حتى لا تُقفل خارج حسابك.");
      const { data: noMail } = check(await createAdminClient().from("user_roles").select("users!inner(full_name, contact_email, is_active), roles!inner(kind)").eq("roles.kind", "admin").eq("users.is_active", true).is("users.contact_email", null));
      if (noMail?.length) throw new ActionError("أدمن بلا بريد محفوظ: احفظ بريده أولاً حتى لا يُمنع من الدخول.");
    }
    check(await supabase.from("settings").update({ value: { ...sec, email_code: enabled } }).eq("key", "admin_security"));
  });
}

/** Forget every trusted device of a person: his next sign-in from each device asks for a code again. */
export async function forgetDevicesAction(userId: string): Promise<ActionResult> {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, error: "طلب غير صالح" };
  return adminAction(async ({ supabase }) => {
    check(await supabase.rpc("forget_devices", { p_user: userId }));
  });
}
