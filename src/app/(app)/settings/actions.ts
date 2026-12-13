"use server";

import { adminAction, check, ActionError, type ActionResult } from "@/lib/actions";
import { validateSetting, type SettingKey } from "@/lib/settings";

const KEYS: SettingKey[] = ["sla", "approvals", "notifications", "incidents", "features", "evaluation", "maintenance"];

export async function saveSettingAction(key: SettingKey, value: unknown): Promise<ActionResult> {
  if (!KEYS.includes(key)) return { ok: false, error: "إعداد غير معروف" };
  const problem = validateSetting(key, value);
  if (problem) return { ok: false, error: problem };
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("settings").update({ value }).eq("key", key));
  });
}

export async function addDepartmentAction(name: string): Promise<ActionResult> {
  const n = String(name ?? "").trim();
  if (n.length < 2) return { ok: false, error: "اكتب اسم القسم" };
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("departments").insert({ name: n }));
  });
}

export async function renameDepartmentAction(id: string, name: string): Promise<ActionResult> {
  const n = String(name ?? "").trim();
  if (n.length < 2) return { ok: false, error: "اكتب اسم القسم" };
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("departments").update({ name: n }).eq("id", id));
  });
}

export async function deleteDepartmentAction(id: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const { count } = check(await supabase.from("users").select("id", { count: "exact", head: true }).eq("department_id", id));
    if (count) throw new ActionError(`لا يمكن حذف القسم لأن فيه ${count} مستخدمين.`);
    check(await supabase.from("departments").delete().eq("id", id));
  });
}
