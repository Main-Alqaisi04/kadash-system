import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Placement, Kind, UserScreenRow } from "@/lib/permissions";

/** Read helpers for the admin pages. They run as the signed-in user, so RLS applies. */

export type RoleRow = { id: string; key: string; name_ar: string; kind: Kind; is_system: boolean; sort: number; nav_mode: "bottom" | "side" | "none" };
export type DepartmentRow = { id: string; name: string };

export type UserRow = {
  id: string;
  username: string;
  fullName: string;
  phone: string | null;
  contactEmail: string | null;
  isActive: boolean;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  failedLoginCount: number;
  /** the main role (highest kind); roleName joins every role, e.g. "سائق، مهندس" */
  roleId: string;
  roleKey: string;
  roleName: string;
  roleIds: string[];
  roleKeys: string[];
  kind: Kind;
  departmentId: string | null;
  departmentName: string | null;
  departmentIds: string[];
  managerId: string | null;
  managerName: string | null;
  managerIds: string[];
};

export type UserStatus = "active" | "inactive" | "locked";
export function statusOf(u: Pick<UserRow, "isActive" | "lockedUntil">): UserStatus {
  if (!u.isActive) return "inactive";
  if (u.lockedUntil && new Date(u.lockedUntil) > new Date()) return "locked";
  return "active";
}

export async function getRoles(): Promise<RoleRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("roles").select("id, key, name_ar, kind, is_system, sort, nav_mode").order("sort");
  if (error) throw error;
  return (data ?? []) as RoleRow[];
}

export async function getDepartments(): Promise<DepartmentRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("departments").select("id, name").order("name");
  if (error) throw error;
  return data ?? [];
}

type RawUser = {
  id: string;
  username: string;
  full_name: string;
  phone: string | null;
  contact_email: string | null;
  is_active: boolean;
  locked_until: string | null;
  last_login_at: string | null;
  failed_login_count: number;
  role_id: string;
  department_id: string | null;
  created_at: string;
};

export async function listUsers(): Promise<UserRow[]> {
  const supabase = await createClient();
  const [users, lines, roles, depts, userRoles, userDepts] = await Promise.all([
    supabase
      .from("users")
      .select("id, username, full_name, phone, contact_email, is_active, locked_until, last_login_at, created_at, failed_login_count, role_id, department_id")
      .eq("status", "active")
      .order("full_name"),
    supabase.from("reporting_lines").select("user_id, manager_id"),
    getRoles(),
    getDepartments(),
    supabase.from("user_roles").select("user_id, role_id"),
    supabase.from("user_departments").select("user_id, department_id"),
  ]);
  if (users.error) throw users.error;
  if (lines.error) throw lines.error;
  if (userRoles.error) throw userRoles.error;
  if (userDepts.error) throw userDepts.error;

  const rawUsers = (users.data ?? []) as RawUser[];
  const nameById = new Map(rawUsers.map((u) => [u.id, u.full_name]));
  const group = (rows: { user_id: string; [k: string]: unknown }[] | null, key: string) => {
    const m = new Map<string, string[]>();
    for (const r of rows ?? []) (m.get(r.user_id) ?? m.set(r.user_id, []).get(r.user_id)!).push(r[key] as string);
    return m;
  };
  const managersOf = group(lines.data, "manager_id");
  const rolesOf = group(userRoles.data, "role_id");
  const deptsOf = group(userDepts.data, "department_id");
  const roleById = new Map(roles.map((r) => [r.id, r]));
  const deptById = new Map(depts.map((d) => [d.id, d.name]));
  const KIND_RANK = { admin: 0, manager: 1, employee: 2 } as const;

  return rawUsers.map((u) => {
    const role = roleById.get(u.role_id)!;
    const managerIds = managersOf.get(u.id) ?? [];
    const myRoles = (rolesOf.get(u.id) ?? [u.role_id])
      .map((id) => roleById.get(id))
      .filter((r): r is RoleRow => !!r)
      .sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.sort - b.sort);
    const departmentIds = deptsOf.get(u.id) ?? [];
    return {
      id: u.id,
      username: u.username,
      fullName: u.full_name,
      phone: u.phone,
      contactEmail: u.contact_email,
      isActive: u.is_active,
      lockedUntil: u.locked_until && new Date(u.locked_until) > new Date() ? u.locked_until : null,
      lastLoginAt: u.last_login_at,
      createdAt: u.created_at,
      failedLoginCount: u.failed_login_count,
      roleId: u.role_id,
      roleKey: role?.key ?? "",
      roleName: myRoles.map((r) => r.name_ar).join("، "),
      roleIds: myRoles.map((r) => r.id),
      roleKeys: myRoles.map((r) => r.key),
      kind: role?.kind ?? "employee",
      departmentId: u.department_id,
      departmentName: departmentIds.length ? departmentIds.map((d) => deptById.get(d) ?? "").filter(Boolean).join("، ") : null,
      departmentIds,
      managerId: managerIds[0] ?? null,
      managerName: managerIds.length ? managerIds.map((m) => nameById.get(m) ?? "").filter(Boolean).join("، ") : null,
      managerIds,
    };
  });
}

export type Registration = { id: string; username: string; fullName: string; phone: string | null; createdAt: string; status: "pending" | "rejected"; rejectReason: string | null };

/** Registration requests: waiting first, then rejected. */
export async function listRegistrations(): Promise<Registration[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("users")
    .select("id, username, full_name, phone, created_at, status, reject_reason")
    .in("status", ["pending", "rejected"])
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? [])
    .map((u) => ({ id: u.id, username: u.username, fullName: u.full_name, phone: u.phone, createdAt: u.created_at, status: u.status as "pending" | "rejected", rejectReason: u.reject_reason }))
    .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
}

export type RoleDefaults = {
  screens: Record<string, boolean>;
  /** where each visible screen appears (decision 49) */
  placement: Record<string, Placement>;
  perms: string[];
};

export async function getRoleDefaults(roleId: string): Promise<RoleDefaults> {
  const supabase = await createClient();
  const [screens, perms] = await Promise.all([
    supabase.from("role_screens").select("screen_key, visible, placement").eq("role_id", roleId),
    supabase.from("role_permissions").select("permission_key").eq("role_id", roleId),
  ]);
  if (screens.error) throw screens.error;
  if (perms.error) throw perms.error;
  return {
    screens: Object.fromEntries((screens.data ?? []).map((r) => [r.screen_key, r.visible])),
    placement: Object.fromEntries((screens.data ?? []).map((r) => [r.screen_key, r.placement as Placement])),
    perms: (perms.data ?? []).map((r) => r.permission_key as string),
  };
}

/** All role defaults at once (bulk edit + roles list). */
export async function getAllRoleDefaults(): Promise<Record<string, RoleDefaults>> {
  const supabase = await createClient();
  const [screens, perms] = await Promise.all([
    supabase.from("role_screens").select("role_id, screen_key, visible, placement"),
    supabase.from("role_permissions").select("role_id, permission_key"),
  ]);
  if (screens.error) throw screens.error;
  if (perms.error) throw perms.error;
  const out: Record<string, RoleDefaults> = {};
  const blank = (): RoleDefaults => ({ screens: {}, placement: {}, perms: [] });
  for (const r of screens.data ?? []) {
    const d = (out[r.role_id] ??= blank());
    d.screens[r.screen_key] = r.visible;
    d.placement[r.screen_key] = r.placement as Placement;
  }
  for (const r of perms.data ?? []) (out[r.role_id] ??= blank()).perms.push(r.permission_key);
  return out;
}

export type UserOverrides = {
  screens: UserScreenRow[];
  perms: Record<string, boolean>;
  recipients: { deliver: string[]; assign: string[] };
};

export async function getUserOverrides(userId: string): Promise<UserOverrides> {
  const supabase = await createClient();
  const [screens, perms, recipients] = await Promise.all([
    supabase.from("user_screens").select("screen_key, visible, sort_order, placement").eq("user_id", userId),
    supabase.from("user_permission_overrides").select("permission_key, granted").eq("user_id", userId),
    supabase.from("allowed_recipients").select("recipient_id, context").eq("user_id", userId),
  ]);
  if (screens.error) throw screens.error;
  if (perms.error) throw perms.error;
  if (recipients.error) throw recipients.error;
  return {
    screens: (screens.data ?? []).map((r) => ({
      key: r.screen_key,
      visible: r.visible,
      sort: r.sort_order,
      placement: r.placement as Placement | null,
    })),
    perms: Object.fromEntries((perms.data ?? []).map((r) => [r.permission_key, r.granted])),
    recipients: {
      deliver: (recipients.data ?? []).filter((r) => r.context === "deliver").map((r) => r.recipient_id),
      assign: (recipients.data ?? []).filter((r) => r.context === "assign").map((r) => r.recipient_id),
    },
  };
}

/** Everyone under the user, at any depth. */
export async function getTeamIds(userId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("team_of", { p_manager: userId });
  if (error) throw error;
  return ((data ?? []) as unknown as string[]).map(String);
}

export type AuditRow = {
  id: string;
  seq: number;
  created_at: string;
  actor_id: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  target_user_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string | null;
  reverted_at: string | null;
};

export type AuditFilters = {
  actor?: string;
  action?: string;
  table?: string;
  from?: string;
  to?: string;
  target?: string;
  /** hide changes made by the system (migrations, seed, login counters) */
  hideSystem?: boolean;
  limit?: number;
};

export async function getAudit(f: AuditFilters = {}): Promise<AuditRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from("audit_log")
    .select("id, seq, created_at, actor_id, action, table_name, record_id, target_user_id, before, after, reason, reverted_at")
    .order("seq", { ascending: false })
    .limit(f.limit ?? 200);
  if (f.actor === "system") q = q.is("actor_id", null);
  else if (f.actor) q = q.eq("actor_id", f.actor);
  if (f.hideSystem && !f.actor) q = q.not("actor_id", "is", null);
  if (f.action) q = q.eq("action", f.action);
  if (f.table) q = q.eq("table_name", f.table);
  if (f.target) q = q.or(`target_user_id.eq.${f.target},actor_id.eq.${f.target}`);
  if (f.from) q = q.gte("created_at", `${f.from}T00:00:00`);
  if (f.to) q = q.lte("created_at", `${f.to}T23:59:59.999`);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as AuditRow[];
}

/** Records that changed after a given audit entry (an older entry can't be undone). */
export async function latestSeqByRecord(rows: AuditRow[]): Promise<Map<string, number>> {
  const supabase = await createClient();
  const ids = [...new Set(rows.map((r) => r.record_id).filter(Boolean))] as string[];
  const out = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from("audit_log")
      .select("table_name, record_id, seq")
      .in("record_id", ids.slice(i, i + 100));
    if (error) throw error;
    for (const r of data ?? []) {
      const k = `${r.table_name}:${r.record_id}`;
      out.set(k, Math.max(out.get(k) ?? 0, r.seq as number));
    }
  }
  return out;
}

export async function getSettings(): Promise<Record<string, unknown>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("key, value");
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
}

export type DirectoryEntry = { id: string; full_name: string; username: string; role_key: string; role_name: string; role_kind: Kind };

export async function getDirectory(): Promise<DirectoryEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("directory");
  if (error) throw error;
  return (data ?? []) as DirectoryEntry[];
}

/** id → name maps for describing audit rows. */
export async function getNames(users?: UserRow[]) {
  const [list, roles, depts] = await Promise.all([users ?? listUsers(), getRoles(), getDepartments()]);
  return {
    users: Object.fromEntries(list.map((u) => [u.id, u.fullName])),
    roles: Object.fromEntries(roles.map((r) => [r.id, r.name_ar])),
    departments: Object.fromEntries(depts.map((d) => [d.id, d.name])),
  };
}
