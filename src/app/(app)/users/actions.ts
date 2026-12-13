"use server";

import { adminAction, check, ActionError, type ActionResult } from "@/lib/actions";
import { usernameToEmail } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { SCREEN_KEYS } from "@/lib/nav";
import { type Placement, PERMISSION_KEYS } from "@/lib/permissions";
import { passwordProblem, usernameProblem } from "@/lib/password";

type Supa = Parameters<Parameters<typeof adminAction>[0]>[0]["supabase"];

const BAN_FOREVER = "876000h"; // ~100 years

const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const optUuid = (v: unknown) => (isUuid(v) ? v : null);
const clean = (v: unknown) => String(v ?? "").trim();

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------
export type CreateUserInput = {
  fullName: string;
  username: string;
  password: string;
  phone: string;
  roleId: string;
  managerId: string | null;
  departmentId: string | null;
};
export type CreateUserResult =
  | { ok: true; id: string; username: string; password: string }
  | { ok: false; error?: string; fields?: Partial<Record<keyof CreateUserInput, string>> };

export async function createUserAction(input: CreateUserInput): Promise<CreateUserResult> {
  const fullName = clean(input.fullName);
  const username = clean(input.username).toLowerCase();
  const password = String(input.password ?? "");
  const fields: Partial<Record<keyof CreateUserInput, string>> = {};
  if (fullName.length < 2) fields.fullName = "اكتب الاسم الكامل";
  const uErr = usernameProblem(username);
  if (uErr) fields.username = uErr;
  const pErr = passwordProblem(password);
  if (pErr) fields.password = pErr;
  if (!isUuid(input.roleId)) fields.roleId = "اختر الدور";
  if (Object.keys(fields).length) return { ok: false, fields };

  let createdAuthId: string | null = null;
  const res = await adminAction(async ({ supabase }) => {
    const { data: taken } = await supabase.from("users").select("id").eq("username", username).maybeSingle();
    if (taken) throw new ActionError("USERNAME_TAKEN");

    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: usernameToEmail(username),
      password,
      email_confirm: true,
      user_metadata: { username },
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
        full_name: fullName,
        phone: clean(input.phone) || null,
        role_id: input.roleId,
        department_id: optUuid(input.departmentId),
      }),
    );
    const managerId = optUuid(input.managerId);
    if (managerId) check(await supabase.from("reporting_lines").insert({ user_id: data.user.id, manager_id: managerId }));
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
  input: { fullName: string; username: string; phone: string },
): Promise<ActionResult> {
  const fullName = clean(input.fullName);
  const username = clean(input.username).toLowerCase();
  if (fullName.length < 2) return { ok: false, error: "اكتب الاسم الكامل" };
  const uErr = usernameProblem(username);
  if (uErr) return { ok: false, error: uErr };

  return adminAction(async ({ supabase }) => {
    const { data: current } = check(await supabase.from("users").select("username").eq("id", userId).single());
    const renamed = current!.username !== username;
    const admin = createAdminClient();
    if (renamed) {
      const { data: taken } = await supabase.from("users").select("id").eq("username", username).maybeSingle();
      if (taken) throw new ActionError("اسم المستخدم مستخدم من قبل");
      const { error } = await admin.auth.admin.updateUserById(userId, {
        email: usernameToEmail(username),
        email_confirm: true,
        user_metadata: { username },
      });
      if (error) throw error;
    }
    const upd = await supabase
      .from("users")
      .update({ full_name: fullName, username, phone: clean(input.phone) || null })
      .eq("id", userId);
    if (upd.error && renamed) {
      await admin.auth.admin.updateUserById(userId, { email: usernameToEmail(current!.username) });
    }
    check(upd);
  });
}

export async function setPasswordAction(userId: string, password: string): Promise<ActionResult> {
  const pErr = passwordProblem(password);
  if (pErr) return { ok: false, error: pErr };
  return adminAction(async ({ supabase }) => {
    const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password });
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
async function setManager(supabase: Supa, userId: string, managerId: string | null) {
  const { data: line } = check(
    await supabase.from("reporting_lines").select("id, manager_id").eq("user_id", userId).maybeSingle(),
  );
  if (!managerId) {
    if (line) check(await supabase.from("reporting_lines").delete().eq("id", line.id));
    return;
  }
  if (line?.manager_id === managerId) return;
  if (line) check(await supabase.from("reporting_lines").update({ manager_id: managerId }).eq("id", line.id));
  else check(await supabase.from("reporting_lines").insert({ user_id: userId, manager_id: managerId }));
}

export async function updateRoleLineAction(
  userId: string,
  input: { roleId: string; managerId: string | null; departmentId: string | null },
): Promise<ActionResult> {
  if (!isUuid(input.roleId)) return { ok: false, error: "اختر الدور" };
  return adminAction(async ({ supabase }) => {
    check(
      await supabase
        .from("users")
        .update({ role_id: input.roleId, department_id: optUuid(input.departmentId) })
        .eq("id", userId),
    );
    await setManager(supabase, userId, optUuid(input.managerId));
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
  roleId?: string;
  managerId?: string | "none";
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
      if (input.roleId && isUuid(input.roleId)) {
        check(await supabase.from("users").update({ role_id: input.roleId }).eq("id", userId));
      }
      if (input.managerId) {
        await setManager(supabase, userId, input.managerId === "none" ? null : optUuid(input.managerId));
      }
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
export type CopyParts = { screens: boolean; perms: boolean; recipients: boolean; role: boolean; manager: boolean };

export async function copySettingsAction(
  sourceId: string,
  targetIds: string[],
  parts: CopyParts,
): Promise<ActionResult<number>> {
  const targets = (targetIds ?? []).filter((id) => isUuid(id) && id !== sourceId);
  if (!targets.length) return { ok: false, error: "اختر مستخدماً واحداً على الأقل" };
  if (!Object.values(parts).some(Boolean)) return { ok: false, error: "اختر ما تريد نسخه" };

  return adminAction(async ({ supabase }) => {
    const [src, screens, perms, recips, line] = await Promise.all([
      supabase.from("users").select("role_id").eq("id", sourceId).single(),
      supabase.from("user_screens").select("screen_key, visible, sort_order, placement").eq("user_id", sourceId),
      supabase.from("user_permission_overrides").select("permission_key, granted").eq("user_id", sourceId),
      supabase.from("allowed_recipients").select("recipient_id, context").eq("user_id", sourceId),
      supabase.from("reporting_lines").select("manager_id").eq("user_id", sourceId).maybeSingle(),
    ]);
    [src, screens, perms, recips, line].forEach(check);

    for (const userId of targets) {
      if (parts.role) check(await supabase.from("users").update({ role_id: src.data!.role_id }).eq("id", userId));
      if (parts.manager) {
        const m = line.data?.manager_id ?? null;
        await setManager(supabase, userId, m === userId ? null : m);
      }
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
