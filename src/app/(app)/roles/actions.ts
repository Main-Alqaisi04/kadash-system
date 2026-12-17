"use server";

import { adminAction, check, ActionError, type ActionResult } from "@/lib/actions";
import { SCREEN_KEYS } from "@/lib/nav";
import { type Placement, PERMISSION_KEYS, type Kind } from "@/lib/permissions";

const KINDS: Kind[] = ["admin", "manager", "employee"];

export async function createRoleAction(name: string, kind: Kind): Promise<ActionResult<string>> {
  const nameAr = String(name ?? "").trim();
  if (nameAr.length < 2) return { ok: false, error: "اكتب اسم الدور" };
  if (!KINDS.includes(kind)) return { ok: false, error: "اختر نوع الدور" };
  return adminAction(async ({ supabase }) => {
    const key = `custom_${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;
    const { data } = check(
      await supabase.from("roles").insert({ key, name_ar: nameAr, kind, is_system: false, sort: 200 }).select("id").single(),
    );
    return data!.id as string;
  });
}

/** Saves name + default screens + default permissions. Only real changes are written (audit stays readable). */
export async function saveRoleAction(
  roleId: string,
  /** screens: the visible screens and where each appears */
  input: { name: string; kind?: Kind; navMode?: "bottom" | "side" | "none"; screens: Record<string, Placement>; perms: string[] },
): Promise<ActionResult> {
  const nameAr = String(input.name ?? "").trim();
  if (nameAr.length < 2) return { ok: false, error: "اكتب اسم الدور" };
  return adminAction(async ({ supabase }) => {
    const { data: role } = check(await supabase.from("roles").select("id, name_ar, kind, is_system, nav_mode").eq("id", roleId).single());
    const patch: Record<string, unknown> = {};
    if (role!.name_ar !== nameAr) patch.name_ar = nameAr;
    if (input.kind && !role!.is_system && input.kind !== role!.kind && KINDS.includes(input.kind)) patch.kind = input.kind;
    if (input.navMode && ["bottom", "side", "none"].includes(input.navMode) && input.navMode !== role!.nav_mode) patch.nav_mode = input.navMode;
    if (Object.keys(patch).length) check(await supabase.from("roles").update(patch).eq("id", roleId));

    // Screens: one row per visible screen, with its placement.
    const validScreens = new Set<string>(SCREEN_KEYS);
    const want = new Map(
      Object.entries(input.screens ?? {})
        .filter(([k]) => validScreens.has(k))
        .map(([k, p]) => [k, p === "more" ? ("more" as const) : ("main" as const)]),
    );
    const { data: rs } = check(
      await supabase.from("role_screens").select("id, screen_key, visible, placement").eq("role_id", roleId),
    );
    const del = (rs ?? []).filter((r) => !want.has(r.screen_key) || !r.visible).map((r) => r.id);
    if (del.length) check(await supabase.from("role_screens").delete().in("id", del));
    const have = new Map((rs ?? []).filter((r) => r.visible).map((r) => [r.screen_key, r]));
    for (const [screen_key, placement] of want) {
      const row = have.get(screen_key);
      if (row && row.placement !== placement)
        check(await supabase.from("role_screens").update({ placement }).eq("id", row.id));
    }
    const add = [...want]
      .filter(([k]) => !have.has(k))
      .map(([screen_key, placement]) => ({ role_id: roleId, screen_key, visible: true, placement }));
    if (add.length) check(await supabase.from("role_screens").insert(add));

    // Permissions (admins have all implicitly; nothing to store).
    if ((patch.kind ?? role!.kind) !== "admin") {
      const validPerms = new Set(PERMISSION_KEYS);
      const wantP = new Set(input.perms.filter((k) => validPerms.has(k)));
      const { data: rp } = check(await supabase.from("role_permissions").select("id, permission_key").eq("role_id", roleId));
      const delP = (rp ?? []).filter((r) => !wantP.has(r.permission_key)).map((r) => r.id);
      if (delP.length) check(await supabase.from("role_permissions").delete().in("id", delP));
      const haveP = new Set((rp ?? []).map((r) => r.permission_key));
      const addP = [...wantP].filter((k) => !haveP.has(k)).map((permission_key) => ({ role_id: roleId, permission_key }));
      if (addP.length) check(await supabase.from("role_permissions").insert(addP));
    }
  });
}

export async function deleteRoleAction(roleId: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const { data: role } = check(await supabase.from("roles").select("is_system").eq("id", roleId).single());
    if (role!.is_system) throw new ActionError("لا يمكن حذف دور أساسي في النظام.");
    const { count } = check(await supabase.from("user_roles").select("id", { count: "exact", head: true }).eq("role_id", roleId));
    if (count) throw new ActionError(`لا يمكن حذف الدور لأن فيه ${count} مستخدمين. انقلهم لدور آخر أولاً.`);
    check(await supabase.from("roles").delete().eq("id", roleId));
  });
}
