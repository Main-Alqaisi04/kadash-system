"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { getCurrentUser } from "@/lib/auth";
import { authEmailOf, authPassword } from "@/lib/identity";
import { friendlyError, type ActionResult } from "@/lib/actions";
import { passwordProblem } from "@/lib/password";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type PasswordFields = { current?: string; next?: string; confirm?: string };

/** حسابي → تغيير كلمة المرور: current password + new password twice. */
export async function changeOwnPasswordAction(
  current: string,
  next: string,
  confirm: string,
): Promise<ActionResult<undefined> & { fields?: PasswordFields }> {
  const fields: PasswordFields = {};
  if (!current) fields.current = "اكتب كلمة المرور الحالية";
  const isAdmin = (await getCurrentUser())?.isAdmin ?? false;
  const p = passwordProblem(next ?? "", isAdmin);
  if (p) fields.next = p;
  if (!fields.next && next !== confirm) fields.confirm = "الكلمتان غير متطابقتين";
  if (!fields.next && next === current) fields.next = "اختر كلمة مختلفة عن الحالية";
  if (Object.keys(fields).length) return { ok: false, error: "راجع الحقول", fields };

  try {
    const me = await getCurrentUser();
    if (!me) return { ok: false, error: "انتهت جلستك. ادخل من جديد." };

    // Check the current password with a throwaway client, so this device's session is untouched.
    const probe = createPlainClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const supabase = await createClient();
    const { data: own } = await supabase.from("users").select("username, auth_email").eq("id", me.id).single();
    const { error: wrong } = await probe.auth.signInWithPassword({ email: authEmailOf(own!), password: authPassword(current) });
    if (wrong) return { ok: false, error: "كلمة المرور الحالية غير صحيحة", fields: { current: "كلمة المرور الحالية غير صحيحة" } };
    await probe.auth.signOut({ scope: "local" });

    const { error } = await supabase.auth.updateUser({ password: authPassword(next) });
    if (error) throw error;
    await supabase.rpc("audit_event", { p_action: "password_change", p_table: "users", p_record: me.id, p_target: me.id });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Save or remove this device's Web Push subscription (own rows only, by RLS). */
export async function savePushSubscriptionAction(sub: { endpoint: string; p256dh: string; auth: string } | null, endpointToRemove?: string): Promise<ActionResult> {
  try {
    const me = await getCurrentUser();
    if (!me) return { ok: false, error: "انتهت الجلسة. سجّل الدخول من جديد." };
    const supabase = await createClient();
    if (sub) {
      const { error } = await supabase.from("push_subscriptions").upsert({ user_id: me.id, ...sub }, { onConflict: "endpoint" });
      if (error) throw error;
    } else if (endpointToRemove) {
      await supabase.from("push_subscriptions").delete().eq("endpoint", endpointToRemove);
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}
