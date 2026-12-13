"use server";

import { adminAction, check, ActionError, type ActionResult } from "@/lib/actions";
import { validateSetting, type SettingKey } from "@/lib/settings";

const KEYS: SettingKey[] = ["company", "sla", "approvals", "notifications", "incidents", "features", "evaluation", "maintenance"];

export async function saveSettingAction(key: SettingKey, value: unknown): Promise<ActionResult> {
  if (!KEYS.includes(key)) return { ok: false, error: "إعداد غير معروف" };
  const problem = validateSetting(key, value);
  if (problem) return { ok: false, error: problem };
  if (key === "company") {
    const c = value as { name_ar: string; name_en: string };
    value = { name_ar: c.name_ar.trim(), name_en: c.name_en.trim() };
  }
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

// Warehouses, vehicles, external parties (Phase 2) ---------------------------------------
const tx = (v: unknown) => String(v ?? "").trim();

export async function saveWarehouseAction(input: { id?: string; name: string; location: string; keeperId: string | null; active: boolean }): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    if (!tx(input.name)) throw new ActionError("اكتب اسم المستودع");
    const row = { name: tx(input.name), location: tx(input.location) || null, keeper_id: input.keeperId || null, active: input.active };
    if (input.id) check(await supabase.from("warehouses").update(row).eq("id", input.id));
    else check(await supabase.from("warehouses").insert(row));
  });
}

export async function saveVehicleAction(input: { id?: string; plate: string; name: string; driverId: string | null; active: boolean }): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    if (!tx(input.plate)) throw new ActionError("اكتب رقم اللوحة");
    const row = { plate: tx(input.plate), name: tx(input.name) || null, driver_id: input.driverId || null, active: input.active };
    if (input.id) check(await supabase.from("vehicles").update(row).eq("id", input.id));
    else check(await supabase.from("vehicles").insert(row));
  });
}

export async function savePartyAction(input: {
  id?: string;
  name: string;
  kind: "supplier" | "contractor";
  phone: string;
  projectId: string | null;
  notes: string;
  active: boolean;
}): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    if (!tx(input.name)) throw new ActionError("اكتب الاسم");
    if (!["supplier", "contractor"].includes(input.kind)) throw new ActionError("اختر النوع");
    const row = {
      name: tx(input.name),
      kind: input.kind,
      phone: tx(input.phone) || null,
      project_id: input.kind === "contractor" ? input.projectId || null : null,
      notes: tx(input.notes) || null,
      active: input.active,
    };
    if (input.id) check(await supabase.from("external_parties").update(row).eq("id", input.id));
    else check(await supabase.from("external_parties").insert(row));
  });
}

export async function deleteStructureRowAction(table: "warehouses" | "vehicles" | "external_parties", id: string): Promise<ActionResult> {
  if (!["warehouses", "vehicles", "external_parties"].includes(table)) return { ok: false, error: "طلب غير صالح" };
  return adminAction(async ({ supabase }) => {
    check(await supabase.from(table).delete().eq("id", id));
  });
}
