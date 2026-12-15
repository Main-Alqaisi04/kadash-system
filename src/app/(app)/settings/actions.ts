"use server";

import { updateTag } from "next/cache";
import { adminAction, check, ActionError, type ActionResult } from "@/lib/actions";
import { validateSetting, type SettingKey } from "@/lib/settings";

const KEYS: SettingKey[] = ["company", "sla", "approvals", "notifications", "incidents", "custody", "features", "evaluation", "maintenance"];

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

export async function saveWarehouseAction(input: {
  id?: string; name: string; location: string; kind: "main" | "project"; projectId: string | null; keeperIds: string[]; active: boolean;
}): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    if (!tx(input.name)) throw new ActionError("اكتب اسم المستودع");
    if (!["main", "project"].includes(input.kind)) throw new ActionError("اختر نوع المستودع");
    const keepers = [...new Set((input.keeperIds ?? []).filter(Boolean))];
    const row = {
      name: tx(input.name), location: tx(input.location) || null, active: input.active, kind: input.kind,
      project_id: input.kind === "project" ? input.projectId || null : null, keeper_id: keepers[0] ?? null,
    };
    let id = input.id;
    if (id) check(await supabase.from("warehouses").update(row).eq("id", id));
    else {
      const ins = await supabase.from("warehouses").insert(row).select("id").single();
      check(ins);
      id = ins.data!.id;
    }
    // keepers: add the new ones, remove the ones taken off
    const { data: cur } = await supabase.from("warehouse_keepers").select("user_id").eq("warehouse_id", id!);
    const have = new Set((cur ?? []).map((k) => k.user_id));
    const add = keepers.filter((u) => !have.has(u));
    const drop = [...have].filter((u) => !keepers.includes(u));
    if (add.length) check(await supabase.from("warehouse_keepers").insert(add.map((u) => ({ warehouse_id: id!, user_id: u }))));
    if (drop.length) check(await supabase.from("warehouse_keepers").delete().eq("warehouse_id", id!).in("user_id", drop));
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

// V2 A5: label overrides ------------------------------------------------------------------
/** Replace the whole set of label overrides ({ key: custom text }). Empty values are dropped (= default label). */
export async function saveLabelsAction(labels: Record<string, string>): Promise<ActionResult> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(labels ?? {})) {
    const t = String(v ?? "").trim();
    if (!t || !/^[a-z0-9._-]{1,60}$/i.test(k)) continue;
    if (t.length > 60) return { ok: false, error: "التسمية طويلة (الحد 60 حرفاً)" };
    clean[k] = t;
  }
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("settings").update({ value: clean }).eq("key", "labels"));
  });
}

// V2 A3: menu control ------------------------------------------------------------------------
export type MenuItem = { key: string; state: "main" | "more" | "hidden" };

/** Save the ordered menu of a role (role_screens) or of one user (user_screens, an explicit override of the role). */
export async function saveMenuAction(scope: "role" | "user", id: string, items: MenuItem[]): Promise<ActionResult> {
  if (!Array.isArray(items) || items.length > 200) return { ok: false, error: "قيمة غير صالحة" };
  return adminAction(async ({ supabase }) => {
    if (scope === "role") {
      const rows = items.map((it, i) => ({ role_id: id, screen_key: it.key, visible: it.state !== "hidden", placement: it.state === "more" ? "more" : "main", sort_order: i * 10 }));
      check(await supabase.from("role_screens").upsert(rows, { onConflict: "role_id,screen_key" }));
    } else {
      const rows = items.map((it, i) => ({ user_id: id, screen_key: it.key, visible: it.state !== "hidden", placement: it.state === "more" ? "more" : "main", sort_order: i * 10 }));
      check(await supabase.from("user_screens").upsert(rows, { onConflict: "user_id,screen_key" }));
    }
  });
}

/** Drop a user's menu overrides so he follows his role again. */
export async function resetUserMenuAction(userId: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("user_screens").delete().eq("user_id", userId));
  });
}

// V3 R1-K: system identity (name + logo). Admin only; the logo lives in the public "branding" bucket.
const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export async function saveBrandingAction(form: FormData): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
    const { data: cur } = await supabase.from("settings").select("value").eq("key", "branding").maybeSingle();
    const old = (cur?.value ?? {}) as { name?: string; logo_path?: string };
    let logo_path = old.logo_path ?? "";
    const file = form.get("logo");
    if (file instanceof File && file.size > 0) {
      const ext = LOGO_TYPES[file.type];
      if (!ext) throw new ActionError("الشعار يجب أن يكون PNG أو JPG أو WEBP.");
      if (file.size > 1024 * 1024) throw new ActionError("الشعار أكبر من 1 ميغابايت.");
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const store = createAdminClient().storage.from("branding");
      const path = `logo-${Date.now()}.${ext}`;
      const up = await store.upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type });
      if (up.error) throw new ActionError("تعذّر رفع الشعار. أعد المحاولة.");
      if (logo_path) await store.remove([logo_path]);
      logo_path = path;
    }
    check(await supabase.from("settings").update({ value: { name, logo_path } }).eq("key", "branding"));
    updateTag("branding");
  });
}

export async function removeLogoAction(): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const { data: cur } = await supabase.from("settings").select("value").eq("key", "branding").maybeSingle();
    const old = (cur?.value ?? {}) as { name?: string; logo_path?: string };
    if (old.logo_path) {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      await createAdminClient().storage.from("branding").remove([old.logo_path]);
    }
    check(await supabase.from("settings").update({ value: { name: old.name ?? "", logo_path: "" } }).eq("key", "branding"));
    updateTag("branding");
  });
}
