"use server";

import { adminAction, check, ActionError, type ActionResult } from "@/lib/actions";
import { authPassword, newAuthEmail, authEmailOf } from "@/lib/identity";
import { createAdminClient } from "@/lib/supabase/admin";
import { SCREEN_KEYS } from "@/lib/nav";
import { type Placement, PERMISSION_KEYS } from "@/lib/permissions";
import { normalizeUsername, passwordProblem, usernameProblem } from "@/lib/password";

type Supa = Parameters<Parameters<typeof adminAction>[0]>[0]["supabase"];

const BAN_FOREVER = "876000h"; // ~100 years

const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const clean = (v: unknown) => String(v ?? "").trim();
/** does any of these roles have kind admin? (admin accounts need a longer password) */
async function hasAdminRole(roleIds: string[]): Promise<boolean> {
  if (!roleIds.length) return false;
  const { data } = await createAdminClient().from("roles").select("id").in("id", roleIds).eq("kind", "admin").limit(1);
  return !!data?.length;
}
const uuidList = (v: unknown): string[] => [...new Set(Array.isArray(v) ? v.filter(isUuid) : [])];

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------
export type CreateUserInput = {
  fullName: string;
  username: string;
  password: string;
  phone: string;
  roleIds: string[];
  managerIds: string[];
  departmentIds: string[];
};
export type CreateUserResult =
  | { ok: true; id: string; username: string; password: string }
  | { ok: false; error?: string; fields?: Partial<Record<keyof CreateUserInput, string>> };

export async function createUserAction(input: CreateUserInput): Promise<CreateUserResult> {
  const fullName = clean(input.fullName);
  const username = normalizeUsername(input.username ?? "");
  const password = String(input.password ?? "");
  const fields: Partial<Record<keyof CreateUserInput, string>> = {};
  if (fullName.length < 2) fields.fullName = "اكتب الاسم الكامل";
  const uErr = usernameProblem(username);
  if (uErr) fields.username = uErr;
  const roleIds = uuidList(input.roleIds);
  if (!roleIds.length) fields.roleIds = "اختر دوراً واحداً على الأقل";
  // normal users: no password rules; an account that holds an admin role: 8+ characters
  const pErr = passwordProblem(password, roleIds.length > 0 && (await hasAdminRole(roleIds)));
  if (pErr) fields.password = pErr;
  if (Object.keys(fields).length) return { ok: false, fields };

  let createdAuthId: string | null = null;
  const res = await adminAction(async ({ supabase }) => {
    const { data: taken } = await supabase.from("users").select("id").eq("username", username).maybeSingle();
    if (taken) throw new ActionError("USERNAME_TAKEN");

    const admin = createAdminClient();
    const authEmail = newAuthEmail();
    const { data, error } = await admin.auth.admin.createUser({
      email: authEmail,
      password: authPassword(password),
      email_confirm: true,
    });
    if (error || !data.user) {
      if (error?.message?.toLowerCase().includes("already")) throw new ActionError("USERNAME_TAKEN");
      throw error ?? new Error("auth create failed");
    }
    createdAuthId = data.user.id;

    check(
      await supabase.from("users").insert({
        id: data.user.id,
        username,
        auth_email: authEmail,
        full_name: fullName,
        phone: clean(input.phone) || null,
        role_id: roleIds[0],
      }),
    );
    await setRoles(supabase, data.user.id, roleIds);
    await setManagers(supabase, data.user.id, uuidList(input.managerIds));
    await setDepartments(supabase, data.user.id, uuidList(input.departmentIds));
    return data.user.id;
  });

  if (!res.ok) {
    // Roll back the auth account if the profile could not be saved.
    if (createdAuthId) await createAdminClient().auth.admin.deleteUser(createdAuthId).catch(() => {});
    if (res.error === "USERNAME_TAKEN") return { ok: false, fields: { username: "اسم المستخدم مستخدم من قبل" } };
    return { ok: false, error: res.error };
  }
  return { ok: true, id: res.data!, username, password };
}

// ---------------------------------------------------------------------------
// Account tab
// ---------------------------------------------------------------------------
export async function updateAccountAction(
  userId: string,
  input: { fullName: string; username: string; phone: string; contactEmail?: string },
): Promise<ActionResult> {
  const contactEmail = clean(input.contactEmail ?? "");
  if (contactEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) return { ok: false, error: "البريد الإلكتروني غير صحيح" };
  const fullName = clean(input.fullName);
  const username = normalizeUsername(input.username ?? "");
  if (fullName.length < 2) return { ok: false, error: "اكتب الاسم الكامل" };
  const uErr = usernameProblem(username);
  if (uErr) return { ok: false, error: uErr };

  return adminAction(async ({ supabase }) => {
    const { data: current } = check(await supabase.from("users").select("username, auth_email").eq("id", userId).single());
    const renamed = current!.username !== username;
    if (renamed) {
      const { data: taken } = await supabase.from("users").select("id").eq("username", username).maybeSingle();
      if (taken) throw new ActionError("اسم المستخدم مستخدم من قبل");
    }
    // the auth identity never follows the username: an old account pins its current one the first time it is renamed
    check(
      await supabase
        .from("users")
        .update({ full_name: fullName, username, phone: clean(input.phone) || null, contact_email: contactEmail || null, ...(renamed && !current!.auth_email ? { auth_email: authEmailOf(current!) } : {}) })
        .eq("id", userId),
    );
  });
}

export async function setPasswordAction(userId: string, password: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const { data: target } = check(await supabase.from("users").select("role_id").eq("id", userId).single());
    const pErr = passwordProblem(password, await hasAdminRole(target?.role_id ? [target.role_id] : []));
    if (pErr) throw new ActionError(pErr);
    const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password: authPassword(password) });
    if (error) throw error;
    check(
      await supabase.rpc("audit_event", {
        p_action: "password_reset",
        p_table: "users",
        p_record: userId,
        p_target: userId,
      }),
    );
  });
}

export async function setActiveAction(userId: string, active: boolean): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    // The DB refuses to deactivate the last active admin (LAST_ADMIN), including yourself.
    check(await supabase.from("users").update({ is_active: active }).eq("id", userId));
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: active ? "none" : BAN_FOREVER });
    if (error) throw error;
    if (!active) check(await supabase.rpc("admin_signout_user", { p_user: userId }));
  });
}

export async function unlockAction(userId: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    check(await supabase.rpc("admin_unlock_user", { p_user: userId }));
  });
}

export async function signOutEverywhereAction(userId: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    check(await supabase.rpc("admin_signout_user", { p_user: userId }));
  });
}

// ---------------------------------------------------------------------------
// Role & reporting line
// ---------------------------------------------------------------------------
/** Make a link table (user_roles / reporting_lines / user_departments) match the wanted list: add first, then remove. */
async function syncLinks(
  supabase: Supa,
  table: "user_roles" | "reporting_lines" | "user_departments",
  col: "role_id" | "manager_id" | "department_id",
  userId: string,
  wanted: string[],
) {
  const { data } = check(await supabase.from(table).select(`id, ${col}`).eq("user_id", userId));
  const rows = (data ?? []) as unknown as Record<string, string>[];
  const have = new Set(rows.map((r) => r[col]));
  const want = new Set(wanted.filter((id) => id !== userId || col !== "manager_id"));
  if (table === "user_roles" && want.size === 0) throw new ActionError("يجب أن يبقى للشخص دور واحد على الأقل.");
  const add = [...want].filter((id) => !have.has(id)).map((id) => ({ user_id: userId, [col]: id }));
  if (add.length) check(await supabase.from(table).insert(add));
  const drop = rows.filter((r) => !want.has(r[col])).map((r) => r.id);
  if (drop.length) check(await supabase.from(table).delete().in("id", drop));
}
const setRoles = (s: Supa, userId: string, ids: string[]) => syncLinks(s, "user_roles", "role_id", userId, ids);
const setManagers = (s: Supa, userId: string, ids: string[]) => syncLinks(s, "reporting_lines", "manager_id", userId, ids);
const setDepartments = (s: Supa, userId: string, ids: string[]) => syncLinks(s, "user_departments", "department_id", userId, ids);

export async function updateRoleLineAction(
  userId: string,
  input: { roleIds: string[]; managerIds: string[]; departmentIds: string[] },
): Promise<ActionResult> {
  const roleIds = uuidList(input.roleIds);
  if (!roleIds.length) return { ok: false, error: "اختر دوراً واحداً على الأقل" };
  return adminAction(async ({ supabase }) => {
    await setRoles(supabase, userId, roleIds);
    await setManagers(supabase, userId, uuidList(input.managerIds));
    await setDepartments(supabase, userId, uuidList(input.departmentIds));
  });
}

/** Put a person under a manager (the tree and the phone "نقل إلى"): replaces the manager he was under, or adds one. */
export async function moveUnderManagerAction(userId: string, fromManagerId: string | null, toManagerId: string | null): Promise<ActionResult> {
  if (!isUuid(userId) || (toManagerId && !isUuid(toManagerId))) return { ok: false, error: "طلب غير صالح" };
  return adminAction(async ({ supabase }) => {
    const { data } = check(await supabase.from("reporting_lines").select("manager_id").eq("user_id", userId));
    const set = new Set((data ?? []).map((r) => r.manager_id as string));
    if (fromManagerId) set.delete(fromManagerId);
    if (toManagerId) set.add(toManagerId);
    await setManagers(supabase, userId, [...set]);
  });
}

// ---------------------------------------------------------------------------
// Screens, permissions, selection lists (diff-based: only real changes reach the audit log)
// ---------------------------------------------------------------------------
export type ScreenOverride = { key: string; visible: boolean | null; sort: number | null; placement?: Placement | null };

async function writeUserScreens(supabase: Supa, userId: string, rows: ScreenOverride[]) {
  const valid = new Set<string>(SCREEN_KEYS);
  const desired = new Map(
    rows
      .map((r) => ({ ...r, placement: r.placement === "main" || r.placement === "more" ? r.placement : null }))
      .filter((r) => valid.has(r.key) && (r.visible !== null || r.sort !== null || r.placement !== null))
      .map((r) => [r.key, r]),
  );
  const { data: existing } = check(
    await supabase.from("user_screens").select("id, screen_key, visible, sort_order, placement").eq("user_id", userId),
  );
  const toDelete = (existing ?? []).filter((e) => !desired.has(e.screen_key)).map((e) => e.id);
  if (toDelete.length) check(await supabase.from("user_screens").delete().in("id", toDelete));
  const byKey = new Map((existing ?? []).map((e) => [e.screen_key, e]));
  const upserts = [...desired.values()]
    .filter((r) => {
      const e = byKey.get(r.key);
      return !e || e.visible !== r.visible || e.sort_order !== r.sort || e.placement !== r.placement;
    })
    .map((r) => ({ user_id: userId, screen_key: r.key, visible: r.visible, sort_order: r.sort, placement: r.placement }));
  if (upserts.length) check(await supabase.from("user_screens").upsert(upserts, { onConflict: "user_id,screen_key" }));
}

async function writeUserPerms(supabase: Supa, userId: string, overrides: Record<string, boolean>) {
  const valid = new Set(PERMISSION_KEYS);
  const desired = Object.entries(overrides).filter(([k, v]) => valid.has(k) && typeof v === "boolean");
  const { data: existing } = check(
    await supabase.from("user_permission_overrides").select("id, permission_key, granted").eq("user_id", userId),
  );
  const desiredMap = new Map(desired);
  const toDelete = (existing ?? []).filter((e) => !desiredMap.has(e.permission_key)).map((e) => e.id);
  if (toDelete.length) check(await supabase.from("user_permission_overrides").delete().in("id", toDelete));
  const byKey = new Map((existing ?? []).map((e) => [e.permission_key, e.granted]));
  const upserts = desired
    .filter(([k, v]) => byKey.get(k) !== v)
    .map(([permission_key, granted]) => ({ user_id: userId, permission_key, granted }));
  if (upserts.length)
    check(await supabase.from("user_permission_overrides").upsert(upserts, { onConflict: "user_id,permission_key" }));
}

async function writeRecipients(supabase: Supa, userId: string, context: "deliver" | "assign", ids: string[]) {
  const desired = new Set(ids.filter((id) => isUuid(id) && id !== userId));
  const { data: existing } = check(
    await supabase.from("allowed_recipients").select("id, recipient_id").eq("user_id", userId).eq("context", context),
  );
  const have = new Set((existing ?? []).map((e) => e.recipient_id));
  const toDelete = (existing ?? []).filter((e) => !desired.has(e.recipient_id)).map((e) => e.id);
  if (toDelete.length) check(await supabase.from("allowed_recipients").delete().in("id", toDelete));
  const inserts = [...desired].filter((id) => !have.has(id)).map((recipient_id) => ({ user_id: userId, recipient_id, context }));
  if (inserts.length) check(await supabase.from("allowed_recipients").insert(inserts));
}

export async function saveUserScreensAction(userId: string, rows: ScreenOverride[]): Promise<ActionResult> {
  return adminAction(({ supabase }) => writeUserScreens(supabase, userId, rows));
}

export async function saveUserPermsAction(userId: string, overrides: Record<string, boolean>): Promise<ActionResult> {
  return adminAction(({ supabase }) => writeUserPerms(supabase, userId, overrides));
}

export async function saveRecipientsAction(
  userId: string,
  lists: { deliver: string[]; assign: string[] },
): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    await writeRecipients(supabase, userId, "deliver", lists.deliver ?? []);
    await writeRecipients(supabase, userId, "assign", lists.assign ?? []);
  });
}

// ---------------------------------------------------------------------------
// Bulk edit
// ---------------------------------------------------------------------------
export type BulkInput = {
  userIds: string[];
  /** main / more = show it there; hide = hide it */
  screens?: Record<string, "main" | "more" | "hide">;
  perms?: Record<string, "grant" | "revoke">;
  /** replace the roles / managers / departments of every selected person; addRoleIds only adds */
  roleIds?: string[];
  addRoleIds?: string[];
  managerIds?: string[];
  departmentIds?: string[];
  recipients?: { context: "deliver" | "assign"; add: string[]; remove: string[] };
  active?: boolean;
};

export async function bulkApplyAction(input: BulkInput): Promise<ActionResult<number>> {
  const ids = (input.userIds ?? []).filter(isUuid);
  if (!ids.length) return { ok: false, error: "اختر مستخدماً واحداً على الأقل" };

  const res = await adminAction(async ({ supabase }) => {
    for (const userId of ids) {
      if (input.screens && Object.keys(input.screens).length) {
        const { data: existing } = check(
          await supabase.from("user_screens").select("screen_key, visible, sort_order, placement").eq("user_id", userId),
        );
        const rows = new Map<string, ScreenOverride>(
          (existing ?? []).map((e) => [
            e.screen_key,
            { key: e.screen_key, visible: e.visible, sort: e.sort_order, placement: e.placement as Placement | null },
          ]),
        );
        for (const [key, op] of Object.entries(input.screens)) {
          const prev = rows.get(key);
          rows.set(
            key,
            op === "hide"
              ? { key, visible: false, sort: prev?.sort ?? null, placement: prev?.placement ?? null }
              : { key, visible: true, sort: prev?.sort ?? null, placement: op },
          );
        }
        await writeUserScreens(supabase, userId, [...rows.values()]);
      }
      if (input.perms && Object.keys(input.perms).length) {
        const { data: existing } = check(
          await supabase.from("user_permission_overrides").select("permission_key, granted").eq("user_id", userId),
        );
        const map: Record<string, boolean> = Object.fromEntries((existing ?? []).map((e) => [e.permission_key, e.granted]));
        for (const [key, op] of Object.entries(input.perms)) map[key] = op === "grant";
        await writeUserPerms(supabase, userId, map);
      }
      if (input.roleIds?.length) await setRoles(supabase, userId, uuidList(input.roleIds));
      if (input.addRoleIds?.length) {
        const { data } = check(await supabase.from("user_roles").select("role_id").eq("user_id", userId));
        await setRoles(supabase, userId, [...new Set([...(data ?? []).map((r) => r.role_id as string), ...uuidList(input.addRoleIds)])]);
      }
      if (input.managerIds) await setManagers(supabase, userId, uuidList(input.managerIds));
      if (input.departmentIds) await setDepartments(supabase, userId, uuidList(input.departmentIds));
      if (input.recipients) {
        const { context, add, remove } = input.recipients;
        const { data: existing } = check(
          await supabase.from("allowed_recipients").select("recipient_id").eq("user_id", userId).eq("context", context),
        );
        const set = new Set((existing ?? []).map((e) => e.recipient_id as string));
        add.forEach((id) => set.add(id));
        remove.forEach((id) => set.delete(id));
        await writeRecipients(supabase, userId, context, [...set]);
      }
    }
    if (input.active !== undefined) {
      for (const userId of ids) {
        check(await supabase.from("users").update({ is_active: input.active }).eq("id", userId));
        const { error } = await createAdminClient().auth.admin.updateUserById(userId, {
          ban_duration: input.active ? "none" : BAN_FOREVER,
        });
        if (error) throw error;
        if (!input.active) check(await supabase.rpc("admin_signout_user", { p_user: userId }));
      }
    }
    return ids.length;
  });
  return res;
}

// ---------------------------------------------------------------------------
// Copy settings from one user to others
// ---------------------------------------------------------------------------
export type CopyParts = { screens: boolean; perms: boolean; recipients: boolean; role: boolean; manager: boolean; department?: boolean };

export async function copySettingsAction(
  sourceId: string,
  targetIds: string[],
  parts: CopyParts,
): Promise<ActionResult<number>> {
  const targets = (targetIds ?? []).filter((id) => isUuid(id) && id !== sourceId);
  if (!targets.length) return { ok: false, error: "اختر مستخدماً واحداً على الأقل" };
  if (!Object.values(parts).some(Boolean)) return { ok: false, error: "اختر ما تريد نسخه" };

  return adminAction(async ({ supabase }) => {
    const [src, screens, perms, recips, line, srcDepts] = await Promise.all([
      supabase.from("user_roles").select("role_id").eq("user_id", sourceId),
      supabase.from("user_screens").select("screen_key, visible, sort_order, placement").eq("user_id", sourceId),
      supabase.from("user_permission_overrides").select("permission_key, granted").eq("user_id", sourceId),
      supabase.from("allowed_recipients").select("recipient_id, context").eq("user_id", sourceId),
      supabase.from("reporting_lines").select("manager_id").eq("user_id", sourceId),
      supabase.from("user_departments").select("department_id").eq("user_id", sourceId),
    ]);
    [src, screens, perms, recips, line, srcDepts].forEach(check);

    for (const userId of targets) {
      if (parts.role) await setRoles(supabase, userId, (src.data ?? []).map((r) => r.role_id as string));
      if (parts.manager) await setManagers(supabase, userId, (line.data ?? []).map((m) => m.manager_id as string));
      if (parts.department) await setDepartments(supabase, userId, (srcDepts.data ?? []).map((d) => d.department_id as string));
      if (parts.screens)
        await writeUserScreens(
          supabase,
          userId,
          (screens.data ?? []).map((s) => ({
            key: s.screen_key,
            visible: s.visible,
            sort: s.sort_order,
            placement: s.placement as Placement | null,
          })),
        );
      if (parts.perms)
        await writeUserPerms(
          supabase,
          userId,
          Object.fromEntries((perms.data ?? []).map((p) => [p.permission_key, p.granted])),
        );
      if (parts.recipients) {
        const list = recips.data ?? [];
        await writeRecipients(supabase, userId, "deliver", list.filter((r) => r.context === "deliver").map((r) => r.recipient_id));
        await writeRecipients(supabase, userId, "assign", list.filter((r) => r.context === "assign").map((r) => r.recipient_id));
      }
    }
    return targets.length;
  });
}

// ---------------------------------------------------------------------------
// Clearance (براءة ذمة)
// ---------------------------------------------------------------------------
/** Hand everything a person holds to another person (confirmed ledger movements, same project). Returns the number of movements. */
export async function moveAllCustodyAction(fromId: string, toId: string): Promise<ActionResult<number>> {
  if (!isUuid(fromId) || !isUuid(toId)) return { ok: false, error: "طلب غير صالح" };
  return adminAction(async ({ supabase }) => {
    const { data } = check(await supabase.rpc("move_all_custody", { p_from: fromId, p_to: toId, p_reason: "براءة ذمة" }));
    return Number((data as { docs?: number } | null)?.docs ?? 0);
  });
}
