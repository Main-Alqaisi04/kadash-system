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
  if (msg.includes("HAS_CUSTODY")) return "عنده عهدة. افتح تبويب «براءة الذمة» وانقلها لشخص آخر أولاً.";
  if (msg.includes("HAS_PENDING_TRANSFERS")) return "عنده تسليم في الطريق. انتظر تأكيده أو ألغِه أولاً (تبويب براءة الذمة).";
  if (msg.includes("ROLE_REQUIRED")) return "يجب أن يبقى للشخص دور واحد على الأقل.";
  if (msg.includes("LAST_ADMIN")) return "لا يمكن إيقاف آخر أدمن نشط أو تغيير دوره. أضف أدمن آخر أولاً.";
  if (msg.includes("REPORTING_CYCLE")) return "لا يمكن اختيار هذا المدير لأنه من فريق الموظف نفسه.";
  if (msg.includes("SYSTEM_ROLE_KIND")) return "لا يمكن تغيير نوع دور أساسي في النظام.";
  if (msg.includes("NOT_LATEST")) return "تم تعديل هذا السجل بعد هذا التغيير. تراجع عن التعديل الأحدث أولاً.";
  if (msg.includes("ALREADY_REVERTED")) return "تم التراجع عن هذا التعديل من قبل.";
  if (msg.includes("NOT_REVERTIBLE")) return "لا يمكن التراجع عن هذا النوع من العمليات.";
  if (msg.includes("REASON_REQUIRED")) return "اكتب سبب التراجع.";
  if (msg.includes("ALREADY_IMPORTED")) return "هذا الملف استُورد من قبل. اعكس الاستيراد السابق أولاً إن أردت إعادته.";
  if (msg.includes("LATER_MOVEMENTS")) return "لا يمكن عكس الاستيراد لأن عهدة هؤلاء تحركت بعده. صحّح بحركة تصحيح.";
  if (msg.includes("FRACTION_NOT_ALLOWED")) return "كمية بكسور على وحدة لا تقبل الكسور. صحّح الملف أو فعّل الكسور للوحدة.";
  if (msg.includes("UNKNOWN_UNIT")) return "وحدة غير معروفة في الملف. راجع قسم الوحدات.";
  if (msg.includes("INSUFFICIENT_STOCK")) return "الكمية المتاحة لا تكفي (تشمل ما هو معلق في تسليمات أخرى).";
  if (msg.includes("USE_CLOSE_SHORTAGE")) return "النواقص تُغلق من قائمة النواقص بواسطة الأدمن.";
  if (msg.includes("NOT_REVERSIBLE")) return "لا يمكن عكس هذه العملية.";
  if (msg.includes("ALREADY_REVERSED")) return "عُكست هذه العملية من قبل.";
  if (msg.includes("INVALID_CONDITION")) return "حالة غير صالحة.";
  if (msg.includes("NOT_ALLOWED_RECEIVER")) return "لا يمكنك التسليم لهذا المستلم. اختر من القائمة.";
  if (msg.includes("CONFIRMER_REQUIRED")) return "لا يوجد من يؤكد الاستلام. اختر من يؤكد، وإن كان المستلم مستودعاً فأضف له أميناً من الإعدادات ← المستودعات.";
  if (msg.includes("NOT_PENDING")) return "تمت معالجة هذا الطلب من قبل.";
  if (msg.includes("TEMPLATE_LOCKED")) return "الفورم المعتمد لا يُعدَّل. انسخه كمسودة وعدّل النسخة.";
  if (msg.includes("NO_CRITERIA")) return "الفورم يحتاج بنداً واحداً على الأقل في المرحلة الأولى.";
  if (msg.includes("TEMPLATE_NOT_APPROVED")) return "اعتمد الفورم أولاً ثم أرسله.";
  if (msg.includes("NO_AUDIENCE")) return "لا يوجد أحد ضمن هذا الجمهور بعد الاستثناء.";
  if (msg.includes("SCORES_REQUIRED")) return "قيّم كل البنود قبل الإرسال.";
  if (msg.includes("SCORE_OUT_OF_RANGE")) return "درجة خارج المقياس.";
  if (msg.includes("CYCLE_CLOSED")) return "أُغلقت دورة التقييم هذه.";
  if (msg.includes("STAGE_LOCKED")) return "المرحلة المُرسلة لا تُعدَّل.";
  if (msg.includes("APPROVAL_PENDING")) return "بانتظار اعتماد الإغلاق من المسؤول.";
  if (msg.includes("NOTE_REQUIRED")) return "اكتب ملاحظة (سبب النقص أو الرفض أو القرار).";
  if (msg.includes("PHOTO_REQUIRED")) return "أرفق صورة للبلاغ.";
  if (msg.includes("SIGNATURE_REQUIRED")) return "خذ توقيع الزبون، أو اكتب سبب عدم التوقيع.";
  if (msg.includes("PHOTOS_REQUIRED")) return "أضف صورة قبل وصورة بعد الصيانة أولاً.";
  if (msg.includes("FIELDS_REQUIRED")) return "أكمل الحقول المطلوبة.";
  if (msg.includes("HOLDER_REQUIRED")) return "اختر صاحب العهدة الذي تُخصم منه المادة.";
  if (msg.includes("INVALID_RESOLUTION")) return "هذا القرار غير مناسب لنوع البلاغ.";
  if (msg.includes("NOT_CONSUMABLE")) return "الضوابط والطلبات للمواد المستهلكة فقط.";
  if (msg.includes("ITEM_NOT_FOUND")) return "المادة غير موجودة.";
  if (msg.includes("ASSET_NOT_CONSUMABLE")) return "الأصول والعدة لا تُستهلك: سلّمها أو أرجعها.";
  if (msg.includes("OPEN_BALANCE")) return "ما زال عندك مواد مستهلكة من هذه العملية. سجّل الاستهلاك أو أرجع الفائض أولاً.";
  if (msg.includes("PENDING_OUT")) return "عندك تسليم لم يؤكده المستلم بعد. انتظر تأكيده أو ألغِه.";
  if (msg.includes("SAME_HOLDER")) return "المُسلِّم والمستلم هما نفس الجهة.";
  if (msg.includes("IN_USE")) return `لا يمكن حذف ${msg.split("IN_USE:")[1]?.trim() ?? "العنصر"} لأنه مستخدم في عهدة أو طلب أو بلاغ. أبقِه أو انقل ما عليه أولاً.`;
  if (msg.includes("BAD_STRUCTURE")) return "بيانات الطوابق أو الشقق غير صحيحة: راجع الأرقام.";
  if (msg.includes("NO_LINES")) return "أضف مادة واحدة على الأقل.";
  if (msg.includes("INVALID_QTY")) return "الكمية يجب أن تكون أكبر من صفر.";
  if (msg.includes("NOT_ALLOWED")) return "لا تملك صلاحية لهذه العملية.";
  if (msg.includes("FORBIDDEN")) return "لا تملك صلاحية لهذه العملية.";
  if (err?.code === "23505") return "القيمة مستخدمة من قبل. اختر قيمة أخرى.";
  if (err?.code === "23503") return "لا يمكن الحذف لأنه مستخدم في مكان آخر. يمكنك إيقافه بدلاً من حذفه.";
  if (err?.code === "23514") return "قيمة غير مقبولة. راجع الحقول.";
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

/**
 * Like adminAction, for screens that non-admins may also use (projects.edit, warehouse.edit…).
 * `allowed` is a first check for a clear message; RLS is the real guard.
 */
export async function userAction<T>(
  allowed: (user: CurrentUser) => boolean,
  work: (ctx: { user: CurrentUser; supabase: Awaited<ReturnType<typeof createClient>> }) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "انتهت الجلسة. سجّل الدخول من جديد." };
    if (!user.isAdmin && !allowed(user)) return { ok: false, error: "لا تملك صلاحية لهذه العملية." };
    const supabase = await createClient();
    const data = await work({ user, supabase });
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export const canEditProjects = (u: CurrentUser) => u.permissions.has("projects.edit");
export const canEditCatalog = (u: CurrentUser) =>
  u.permissions.has("projects.edit") || u.permissions.has("warehouse.edit");

/** After a close attempt: did it turn into an approval request instead of closing? (mandatory approval setting) */
export async function closePending(supabase: Awaited<ReturnType<typeof createClient>>, refTable: string, refId: string): Promise<boolean> {
  const { data } = await supabase.from("close_approvals").select("id").eq("ref_table", refTable).eq("ref_id", refId).eq("status", "pending").limit(1);
  return !!data?.length;
}
