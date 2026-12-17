import { connection } from "next/server";
import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readImpersonation } from "@/lib/impersonation";
import { screenByKey } from "@/lib/nav";
import { resolvePermissions, resolveScreens, type Kind, type Placement, type UserScreenRow } from "@/lib/permissions";

export const INTERNAL_EMAIL_DOMAIN = "ops.internal";
export const usernameToEmail = (username: string) => `${username.trim().toLowerCase()}@${INTERNAL_EMAIL_DOMAIN}`;

export type CurrentUser = {
  id: string;
  username: string;
  fullName: string;
  phone: string | null;
  /** the main role (highest kind); roleKeys / roleName cover every role the person holds */
  roleKey: string;
  roleKeys: string[];
  roleName: string;
  kind: Kind;
  isAdmin: boolean;
  department: string | null;
  managerName: string | null;
  /** screens the user may open */
  access: Set<string>;
  /** menu screen keys, in order */
  menu: string[];
  /** the menu split by placement: main menu / المزيد panel */
  main: string[];
  more: string[];
  permissions: Set<string>;
  /** set while an admin is inside this account (الدخول كهذا المستخدم) */
  impersonatedBy: { id: string; name: string } | null;
  navMode: "bottom" | "side" | "none";
  /** V2: label overrides, own prefs (phone/desktop view, dashboard layout, sound) and the role default dashboard layout */
  labels: Record<string, string>;
  prefs: UserPrefs;
  dashDefault: DashboardLayout;
};

export type DashboardLayout = { order?: string[]; hidden?: string[]; collapsed?: string[]; bottom?: string[]; /** the number tiles shown, in order (keys of TILES) */ tiles?: string[] };
export type UserPrefs = { dashboard: DashboardLayout; soundMuted: boolean };

type MeRow = {
  id: string;
  username: string;
  full_name: string;
  phone: string | null;
  is_active: boolean;
  role_key: string;
  role_keys?: string[] | null;
  role_name: string;
  kind: Kind;
  department: string | null;
  manager_name: string | null;
  session_ok: boolean;
  role_screens: Record<string, boolean>;
  role_placement: Record<string, Placement>;
  user_screens: UserScreenRow[];
  role_perms: string[];
  user_perms: Record<string, boolean>;
  role_order: Record<string, number> | null;
  prefs: { dashboard: DashboardLayout; sound_muted: boolean } | null;
  labels: Record<string, string> | null;
  dash_default: DashboardLayout | null;
  is_keeper?: boolean;
  nav_mode?: "bottom" | "side" | "none";
};

/**
 * The signed-in user, or null. One RPC (get_me) per request, deduplicated with React cache.
 * Returns null when signed out, deactivated, or the session was ended by an admin ("sign out everywhere").
 */
const KEEPER_SCREENS: Record<string, boolean> = Object.fromEntries(["warehouse.board", "warehouse.receive", "warehouse.issue", "warehouse.returns", "warehouse.stock"].map((k) => [k, true]));

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // supabase-js reads the clock to check token expiry; wait for a real request first (Cache Components prerender).
  await connection();
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return null;

  const { data, error } = await supabase.rpc("get_me");
  if (error || !data) return null;
  const me = data as MeRow;
  if (!me.is_active || !me.session_ok) return null;

  // the keeper of a warehouse gets the warehouse screens automatically, whatever his role says (R1 36)
  const roleScreens = me.is_keeper ? { ...(me.role_screens ?? {}), ...KEEPER_SCREENS } : (me.role_screens ?? {});
  const { access, menu, main, more } = resolveScreens(
    me.kind,
    roleScreens,
    me.user_screens ?? [],
    me.role_placement ?? {},
    me.role_order ?? {},
  );
  const imp = await readImpersonation();
  return {
    id: me.id,
    username: me.username,
    fullName: me.full_name,
    phone: me.phone,
    roleKey: me.role_key,
    roleKeys: me.role_keys ?? [me.role_key],
    roleName: me.role_name,
    kind: me.kind,
    isAdmin: me.kind === "admin",
    department: me.department,
    managerName: me.manager_name,
    access,
    menu,
    main,
    more,
    permissions: resolvePermissions(me.kind, me.role_perms ?? [], me.user_perms ?? {}),
    navMode: me.nav_mode ?? "bottom",
    impersonatedBy: imp && imp.targetId === me.id ? { id: imp.adminId, name: imp.adminName } : null,
    labels: me.labels ?? {},
    prefs: { dashboard: me.prefs?.dashboard ?? {}, soundMuted: me.prefs?.sound_muted ?? false },
    dashDefault: me.dash_default ?? {},
  };
});

/** For pages: the user, or a redirect to /login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/signout?reason=session");
  return user;
}

/** For pages: the user must be allowed to open this screen (admins always are). */
export async function requireScreen(...keys: string[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.isAdmin || keys.some((k) => user.access.has(k))) return user;
  redirect("/no-access");
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/no-access");
  return user;
}

/** Where to land after login: admins on the dashboard, everyone else on شاشتي (/home) (or their first screen). */
export function homeFor(user: Pick<CurrentUser, "isAdmin" | "menu" | "access">): string {
  if (user.isAdmin) return "/dashboard";
  if (user.access.has("tasks.mine")) return "/home";
  return user.menu.length ? (screenHref(user.menu[0]) ?? "/account") : "/account";
}

function screenHref(key: string) {
  return screenByKey(key)?.href;
}
