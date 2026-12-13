import {
  Building2,
  ClipboardCheck,
  History,
  LayoutDashboard,
  Package,
  Settings,
  Star,
  TriangleAlert,
  User,
  Users,
  Warehouse,
  Wrench,
  type LucideIcon,
} from "lucide-react";

/**
 * Single registry of navigable screens. `key` is the screen key that roles and
 * user_screens enable or disable (Phase 1). The shell only renders keys the user is allowed.
 */
export type NavItem = {
  key: ScreenKey;
  label: string;
  href: string;
  icon: LucideIcon;
  /** shown in the mobile bottom bar */
  mobile?: boolean;
  /** shown in the desktop sidebar */
  sidebar?: boolean;
};

export const SCREEN_KEYS = [
  "dashboard",
  "tasks",
  "custody",
  "report",
  "account",
  "warehouse",
  "projects",
  "maintenance",
  "evaluations",
  "history",
  "users",
  "settings",
] as const;

export type ScreenKey = (typeof SCREEN_KEYS)[number];

export const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "اللوحة", href: "/dashboard", icon: LayoutDashboard, sidebar: true },
  { key: "tasks", label: "مهامي", href: "/tasks", icon: ClipboardCheck, sidebar: true, mobile: true },
  { key: "custody", label: "عهدتي", href: "/custody", icon: Package, sidebar: true, mobile: true },
  { key: "warehouse", label: "المستودع", href: "/warehouse", icon: Warehouse, sidebar: true },
  { key: "projects", label: "المشاريع", href: "/projects", icon: Building2, sidebar: true },
  { key: "maintenance", label: "الصيانة", href: "/maintenance", icon: Wrench, sidebar: true },
  { key: "evaluations", label: "التقييم", href: "/evaluations", icon: Star, sidebar: true },
  { key: "history", label: "السجل (History)", href: "/history", icon: History, sidebar: true },
  { key: "users", label: "المستخدمون", href: "/users", icon: Users, sidebar: true },
  { key: "settings", label: "الإعدادات", href: "/settings", icon: Settings, sidebar: true },
  { key: "report", label: "بلاغ سريع", href: "/report", icon: TriangleAlert, sidebar: true, mobile: true },
  { key: "account", label: "حسابي", href: "/account", icon: User, mobile: true },
];

export function navFor(allowed: readonly string[]) {
  const set = new Set(allowed);
  return NAV_ITEMS.filter((i) => set.has(i.key));
}

export function titleForPath(pathname: string): string {
  const match = NAV_ITEMS.filter((i) => pathname === i.href || pathname.startsWith(i.href + "/")).sort(
    (a, b) => b.href.length - a.href.length,
  )[0];
  return match?.label ?? "منظومة العمليات";
}

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}
