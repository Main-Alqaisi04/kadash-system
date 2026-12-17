"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { authEmailOf } from "@/lib/identity";
import { friendlyError, type ActionResult } from "@/lib/actions";
import { IMP_COOKIE, readImpersonation, type ImpCookie } from "@/lib/impersonation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Admin only: swap this browser to a real session of the target. The database logs it, and every action while it lasts. */
export async function startImpersonationAction(targetId: string): Promise<ActionResult> {
  try {
    // an older impersonation (maybe started in another tab) is ended first, then the new one starts directly
    if (await readImpersonation()) {
      const ended = await stopImpersonationAction();
      if (!ended.ok) return ended;
    }
    const me = await getCurrentUser();
    if (!me || !me.isAdmin) return { ok: false, error: "لا تملك صلاحية لهذه العملية." };
    if (!/^[0-9a-f-]{36}$/i.test(targetId)) return { ok: false, error: "مستخدم غير صالح." };

    const supabase = await createClient();
    const { data: sess } = await supabase.auth.getSession();
    if (!sess.session) return { ok: false, error: "انتهت الجلسة. سجّل الدخول من جديد." };

    const started = await supabase.rpc("impersonation_start", { p_target: targetId });
    if (started.error) return { ok: false, error: "لا يمكن الدخول كأدمن آخر أو كحساب موقوف." };

    const admin = createAdminClient();
    const { data: target } = await admin.from("users").select("username, auth_email").eq("id", targetId).single();
    const link = target && (await admin.auth.admin.generateLink({ type: "magiclink", email: authEmailOf(target) }));
    const hashed = link && !link.error ? link.data.properties.hashed_token : null;
    if (!hashed) {
      await supabase.rpc("impersonation_end", { p_target: targetId });
      return { ok: false, error: "تعذّر الدخول كهذا المستخدم." };
    }

    const value: ImpCookie = { rt: sess.session.refresh_token, adminId: me.id, adminName: me.fullName, targetId };
    (await cookies()).set(IMP_COOKIE, JSON.stringify(value), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 12 * 3600,
    });
    const verified = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: hashed });
    if (verified.error) {
      (await cookies()).delete(IMP_COOKIE);
      await supabase.rpc("impersonation_end", { p_target: targetId });
      return { ok: false, error: "تعذّر الدخول كهذا المستخدم." };
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Back to the admin's own session. */
export async function stopImpersonationAction(): Promise<ActionResult> {
  try {
    const imp = await readImpersonation();
    if (!imp) return { ok: false, error: "لست داخلاً كمستخدم." };
    if (!/^[0-9a-f-]{36}$/i.test(imp.targetId)) {
      (await cookies()).delete(IMP_COOKIE);
      return { ok: false, error: "انتهت الجلسة. سجّل الدخول من جديد." };
    }
    const supabase = await createClient();
    await supabase.auth.signOut({ scope: "local" });
    const back = await supabase.auth.refreshSession({ refresh_token: imp.rt });
    (await cookies()).delete(IMP_COOKIE);
    if (back.error || !back.data.session) return { ok: false, error: "انتهت جلسة الأدمن. سجّل الدخول من جديد." };
    await supabase.rpc("impersonation_end", { p_target: imp.targetId });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}
