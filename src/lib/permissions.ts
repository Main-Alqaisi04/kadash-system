import { GROUPS, SCREENS, screenByKey, type GroupKey } from "./nav";

/** Permission matrix: section (same keys as screen groups) × action. Mirrors 0003_reference_data.sql. */
export const ACTIONS = [
  { key: "view", label: "عرض" },
  { key: "edit", label: "تعديل" },
  { key: "approve", label: "اعتماد" },
  { key: "export", label: "تصدير" },
  { key: "delete", label: "حذف" },
] as const;
export type ActionKey = (typeof ACTIONS)[number]["key"];

export const SECTION_ACTIONS: Record<GroupKey, ActionKey[]> = {
  tasks: ["view", "edit", "delete"],
  warehouse: ["view", "edit", "approve", "export", "delete"],
  custody: ["view", "edit", "approve", "export"],
  reports: ["view", "edit", "approve", "export", "delete"],
  projects: ["view", "edit", "approve", "export", "delete"],
  maintenance: ["view", "edit", "approve", "export", "delete"],
  evaluations: ["view", "edit", "approve", "export"],
  customers: ["view", "edit", "export", "delete"],
  admin: ["view", "export", "delete"],
};

/** Short hint under some actions, so the admin knows what a switch does. */
export const ACTION_HINTS: Partial<Record<string, string>> = {
  "tasks.edit": "تعديل وإعادة إرسال المهام",
  "warehouse.delete": "أرشفة",
  "custody.edit": "تصحيح ونقل العهدة",
  "reports.approve": "إغلاق البلاغات",
  "projects.approve": "اعتماد طلبات المواد",
  "customers.view": "رؤية تقييمات الزبائن",
  "admin.view": "اللوحة وHistory",
  "admin.delete": "أرشفة History",
};

export const PERMISSION_KEYS: string[] = GROUPS.flatMap((g) => SECTION_ACTIONS[g.key].map((a) => `${g.key}.${a}`));

export function actionLabel(a: string) {
  return ACTIONS.find((x) => x.key === a)?.label ?? a;
}

export type Kind = "admin" | "manager" | "employee";

export type Placement = "main" | "more";
export const PLACEMENTS: { key: Placement; label: string }[] = [
  { key: "main", label: "القائمة" },
  { key: "more", label: "المزيد" },
];

export type UserScreenRow = { key: string; visible: boolean | null; sort: number | null; placement?: Placement | null };

/** Screens a non-admin may be given from the admin group (decision 38). */
const NON_ADMIN_ALLOWED_ADMIN_SCREENS = new Set(["admin.dashboard", "admin.history"]);

const ADMIN_HIDDEN = new Set(["evaluations.mine", "tasks.team"]);

export function canHoldScreen(kind: Kind, key: string) {
  const s = screenByKey(key);
  if (!s) return false;
  if (kind === "admin") return true;
  if (s.adminOnly) return false;
  if (s.group === "admin") return NON_ADMIN_ALLOWED_ADMIN_SCREENS.has(key);
  return true;
}

/**
 * Effective screens.
 * - access: what the user may open (admin: everything).
 * - menu: every screen that shows in a menu, in order (admin hiding a screen only removes it from the menu).
 * - main / more: the menu split by placement (decision 49).
 * Priority: user override > role default.
 */
export function resolveScreens(
  kind: Kind,
  roleScreens: Record<string, boolean>,
  userScreens: UserScreenRow[],
  rolePlacement: Record<string, Placement> = {},
  roleOrder: Record<string, number> = {},
): { access: Set<string>; menu: string[]; main: string[]; more: string[] } {
  const overrides = new Map(userScreens.map((u) => [u.key, u]));
  const visible = (key: string) => {
    const o = overrides.get(key);
    if (o && o.visible !== null && o.visible !== undefined) return o.visible;
    return roleScreens[key] === true;
  };

  const access = new Set<string>();
  const menuKeys: string[] = [];
  for (const s of SCREENS) {
    const shown = visible(s.key) && canHoldScreen(kind, s.key);
    if (kind === "admin") access.add(s.key);
    else if (shown) access.add(s.key);
    // the admin is nobody's employee or team member: «تقييمي» and «فريقي» are not in the admin menu (R1 84, 87)
    if (shown && !(kind === "admin" && ADMIN_HIDDEN.has(s.key))) menuKeys.push(s.key);
  }

  const baseIndex = new Map<string, number>(SCREENS.map((s, i) => [s.key, i]));
  const sortOf = (key: string) => overrides.get(key)?.sort ?? roleOrder[key] ?? baseIndex.get(key)! * 10;
  menuKeys.sort((a, b) => sortOf(a) - sortOf(b));
  const placeOf = (key: string): Placement => overrides.get(key)?.placement ?? rolePlacement[key] ?? "main";
  return {
    access,
    menu: menuKeys,
    main: menuKeys.filter((k) => placeOf(k) === "main"),
    more: menuKeys.filter((k) => placeOf(k) === "more"),
  };
}

export function resolvePermissions(
  kind: Kind,
  rolePerms: string[],
  userPerms: Record<string, boolean>,
): Set<string> {
  if (kind === "admin") return new Set(PERMISSION_KEYS);
  const set = new Set<string>();
  for (const key of PERMISSION_KEYS) {
    const o = userPerms[key];
    const granted = o === undefined ? rolePerms.includes(key) : o;
    if (granted) set.add(key);
  }
  return set;
}

export const KIND_LABEL: Record<Kind, string> = { admin: "أدمن", manager: "مدير", employee: "موظف" };
