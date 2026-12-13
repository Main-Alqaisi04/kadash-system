import "server-only";
import { revalidatePath } from "next/cache";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ActionResult<T = void> = { ok: true; data?: T } | { ok: false; error: string };

export class ActionError extends Error {}

/** Database / guard errors → one clear Arabic sentence that says what to do. */
export function friendlyError(e: unknown): string {
  if (e instanceof ActionError) return e.message;
  const err = e as { message?: string; code?: string; hint?: string };
  const msg = err?.message ?? "";
  if (msg.includes("LAST_ADMIN")) return "لا يمكن إيقاف آخر أدمن نشط أو تغيير دوره. أضف أدمن آخر أولاً.";
  if (msg.includes("REPORTING_CYCLE")) return "لا يمكن اختيار هذا المدير لأنه من فريق الموظف نفسه.";
  if (msg.includes("SYSTEM_ROLE_KIND")) return "لا يمكن تغيير نوع دور أساسي في النظام.";
  if (msg.includes("NOT_LATEST")) return "تم تعديل هذا السجل بعد هذا التغيير. تراجع عن التعديل الأحدث أولاً.";
  if (msg.includes("ALREADY_REVERTED")) return "تم التراجع عن هذا التعديل من قبل.";
  if (msg.includes("NOT_REVERTIBLE")) return "لا يمكن التراجع عن هذا النوع من العمليات.";
  if (msg.includes("REASON_REQUIRED")) return "اكتب سبب التراجع.";
  if (msg.includes("FORBIDDEN")) return "لا تملك صلاحية لهذه العملية.";
  if (err?.code === "23505") return "القيمة مستخدمة من قبل. اختر قيمة أخرى.";
  if (err?.code === "23503") return "لا يمكن الحذف لأنه مستخدم في مكان آخر.";
  if (err?.code === "42501") return "لا تملك صلاحية لهذه العملية.";
  console.error("[action]", err?.code, msg);
  return "حدث خطأ أثناء الحفظ. أعد المحاولة.";
}

/** Throw on a Supabase error so `adminAction` turns it into a friendly message. */
export function check<T extends { error: unknown }>(res: T): T {
  if (res.error) throw res.error;
  return res;
}

/**
 * Wrap an admin-only server action: re-checks the session (never trust the client),
 * runs the work as the signed-in admin (RLS + audit trigger see the real actor),
 * refreshes every route so menus and lists update.
 */
export async function adminAction<T>(
  work: (ctx: { user: CurrentUser; supabase: Awaited<ReturnType<typeof createClient>> }) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const user = await getCurrentUser();
    if (!user?.isAdmin) return { ok: false, error: "هذه العملية للأدمن فقط." };
    const supabase = await createClient();
    const data = await work({ user, supabase });
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}
