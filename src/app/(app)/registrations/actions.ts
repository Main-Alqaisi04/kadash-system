"use server";

import { adminAction, check, ActionError, type ActionResult } from "@/lib/actions";
import { createAdminClient } from "@/lib/supabase/admin";

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const ids = (v: unknown): string[] => [...new Set(Array.isArray(v) ? v.filter(isUuid) : [])];

export type ApproveInput = { roleIds: string[]; managerIds: string[]; departmentIds: string[]; projectIds: string[]; warehouseIds: string[] };

/** Approve a registration with everything chosen on one screen, then open the account at the auth service. */
export async function approveRegistrationAction(userId: string, input: ApproveInput): Promise<ActionResult> {
  if (!isUuid(userId)) return { ok: false, error: "طلب غير صالح" };
  const roles = ids(input.roleIds);
  if (!roles.length) return { ok: false, error: "اختر دوراً واحداً على الأقل" };
  return adminAction(async ({ supabase }) => {
    check(
      await supabase.rpc("approve_registration", {
        p_user: userId,
        p_roles: roles,
        p_managers: ids(input.managerIds),
        p_departments: ids(input.departmentIds),
        p_projects: ids(input.projectIds),
        p_warehouses: ids(input.warehouseIds),
      }),
    );
    const { error } = await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: "none" });
    if (error) throw new ActionError("تمت الموافقة لكن تعذّر فتح الحساب. افتح ملف المستخدم وأوقفه ثم فعّله.");
  });
}

export async function rejectRegistrationAction(userId: string, reason: string): Promise<ActionResult> {
  if (!isUuid(userId)) return { ok: false, error: "طلب غير صالح" };
  return adminAction(async ({ supabase }) => {
    check(await supabase.rpc("reject_registration", { p_user: userId, p_reason: String(reason ?? "").trim().slice(0, 300) }));
  });
}

/** Remove a rejected request for good (the auth account goes, the profile row follows). */
export async function deleteRegistrationAction(userId: string): Promise<ActionResult> {
  if (!isUuid(userId)) return { ok: false, error: "طلب غير صالح" };
  return adminAction(async ({ supabase }) => {
    const { data } = check(await supabase.from("users").select("status").eq("id", userId).single());
    if (data?.status !== "rejected") throw new ActionError("يمكن حذف الطلبات المرفوضة فقط.");
    const { error } = await createAdminClient().auth.admin.deleteUser(userId);
    if (error) throw error;
  });
}
