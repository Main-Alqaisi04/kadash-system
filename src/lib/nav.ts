import {
  DoorOpen,
  Eraser,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Bell,
  Boxes,
  Building2,
  ClipboardCheck,
  ClipboardList,
  FileClock,
  FileSpreadsheet,
  FormInput,
  Gauge,
  Hammer,
  History,
  Home,
  Inbox,
  LayoutDashboard,
  Link2,
  ListChecks,
  MessageSquareHeart,
  Package,
  PackageOpen,
  Ruler,
  Settings,
  ShieldCheck,
  Star,
  ThumbsUp,
  TriangleAlert,
  Undo2,
  User,
  UserCheck,
  UserPlus,
  Users,
  UsersRound,
  Warehouse,
  Wrench,
  type LucideIcon,
  MessageSquare,
  Palette,
} from "lucide-react";

/**
 * The ONE registry of screens and screen groups (BUILD_PLAN.md: مجموعات الواجهات).
 * Every phase registers its screens here. Roles (role_screens) and users (user_screens)
 * turn these keys on and off; the shell, the page guards and the admin toggles all read from here.
 * Keys must match supabase/migrations/0003_reference_data.sql.
 */

export const GROUPS = [
  { key: "tasks", label: "المهام" },
  { key: "warehouse", label: "المستودع" },
  { key: "custody", label: "العهدة" },
  { key: "reports", label: "البلاغات" },
  { key: "projects", label: "المشاريع والمواد" },
  { key: "maintenance", label: "الصيانة" },
  { key: "evaluations", label: "التقييم" },
  { key: "customers", label: "الزبائن" },
  { key: "admin", label: "الإدارة" },
] as const;

export type GroupKey = (typeof GROUPS)[number]["key"];

export type Screen = {
  key: string;
  group: GroupKey;
  label: string;
  href: string;
  icon: LucideIcon;
  /** BUILD_PLAN phase that builds the real screen (earlier: a "coming soon" placeholder) */
  phase: number;
  /** in the mobile bottom bar */
  mobile?: boolean;
  /** Users/Roles/Settings/Audit: admins only, whatever the toggles say (decision 38) */
  adminOnly?: boolean;
};

export const SCREENS = [
  { key: "tasks.mine", group: "tasks", label: "شاشتي", href: "/home", icon: ClipboardCheck, phase: 3, mobile: true },
  { key: "tasks.notifications", group: "tasks", label: "الإشعارات", href: "/notifications", icon: Bell, phase: 3 },
  { key: "tasks.team", group: "tasks", label: "فريقي", href: "/team", icon: UsersRound, phase: 9 },

  { key: "warehouse.board", group: "warehouse", label: "لوحة المستودع", href: "/warehouse", icon: Warehouse, phase: 3, mobile: true },
  { key: "warehouse.receive", group: "warehouse", label: "استلام بضاعة", href: "/warehouse/receive", icon: ArrowDownToLine, phase: 3 },
  { key: "warehouse.issue", group: "warehouse", label: "تسليم بضاعة", href: "/warehouse/issue", icon: ArrowUpFromLine, phase: 3 },
  { key: "warehouse.returns", group: "warehouse", label: "استلام من شخص", href: "/warehouse/returns", icon: Undo2, phase: 3 },
  { key: "warehouse.gate", group: "warehouse", label: "حركة البوابة", href: "/guard", icon: DoorOpen, phase: 13 },
  { key: "warehouse.stock", group: "warehouse", label: "الأرصدة", href: "/warehouse/stock", icon: Boxes, phase: 3 },

  { key: "custody.mine", group: "custody", label: "عهدتي", href: "/custody", icon: Package, phase: 2, mobile: true },
  { key: "custody.apartments", group: "custody", label: "عهدة الشقق", href: "/custody/apartments", icon: Home, phase: 3 },
  { key: "custody.move", group: "custody", label: "نقل العهدة", href: "/custody/move", icon: ArrowLeftRight, phase: 3 },

  { key: "reports.new", group: "reports", label: "بلاغ سريع", href: "/report", icon: TriangleAlert, phase: 4, mobile: true },
  { key: "reports.list", group: "reports", label: "قائمة البلاغات", href: "/reports", icon: ClipboardList, phase: 4 },

  { key: "projects.list", group: "projects", label: "المشاريع", href: "/projects", icon: Building2, phase: 2 },
  { key: "projects.items", group: "projects", label: "المواد", href: "/items", icon: PackageOpen, phase: 2 },
  { key: "projects.tools", group: "projects", label: "العدة", href: "/tools", icon: Hammer, phase: 2 },
  { key: "projects.requests", group: "projects", label: "طلب مواد", href: "/requests", icon: ListChecks, phase: 5 },
  { key: "projects.rules", group: "projects", label: "الضوابط", href: "/rules", icon: Ruler, phase: 5 },

  { key: "maintenance.inbox", group: "maintenance", label: "وارد التذاكر", href: "/maintenance", icon: Inbox, phase: 6 },
  { key: "maintenance.assign", group: "maintenance", label: "الإسناد", href: "/maintenance/assign", icon: UserCheck, phase: 6 },
  { key: "maintenance.jobs", group: "maintenance", label: "مهام الصيانة", href: "/maintenance/jobs", icon: Wrench, phase: 6 },

  { key: "evaluations.mine", group: "evaluations", label: "تقييمي", href: "/evaluations", icon: Star, phase: 7 },
  { key: "evaluations.team", group: "evaluations", label: "تقييم الفريق", href: "/evaluations/team", icon: UsersRound, phase: 7 },
  { key: "evaluations.forms", group: "evaluations", label: "بناء الفورمات", href: "/evaluations/forms", icon: FormInput, phase: 7 },
  { key: "evaluations.results", group: "evaluations", label: "النتائج", href: "/evaluations/results", icon: Gauge, phase: 7 },

  { key: "customers.ratings", group: "customers", label: "تقييمات الشقق", href: "/customers/ratings", icon: ThumbsUp, phase: 11 },
  { key: "customers.maintenance_ratings", group: "customers", label: "تقييمات الصيانة", href: "/customers/maintenance-ratings", icon: MessageSquareHeart, phase: 11 },
  { key: "customers.requests", group: "customers", label: "طلبات صيانة الزبائن", href: "/customers/requests", icon: Wrench, phase: 11 },
  { key: "customers.design", group: "customers", label: "طلبات التصميم", href: "/customers/design", icon: Palette, phase: 11 },
  { key: "customers.portal", group: "customers", label: "رابط البوابة", href: "/customers/portal", icon: Link2, phase: 11 },

  { key: "admin.dashboard", group: "admin", label: "اللوحة", href: "/dashboard", icon: LayoutDashboard, phase: 9 },
  { key: "admin.users", group: "admin", label: "المستخدمون", href: "/users", icon: Users, phase: 1, adminOnly: true },
  { key: "admin.registrations", group: "admin", label: "طلبات التسجيل", href: "/registrations", icon: UserPlus, phase: 1, adminOnly: true },
  { key: "admin.roles", group: "admin", label: "الأدوار", href: "/roles", icon: ShieldCheck, phase: 1, adminOnly: true },
  { key: "admin.settings", group: "admin", label: "الإعدادات", href: "/settings", icon: Settings, phase: 1, adminOnly: true },
  { key: "admin.opening", group: "admin", label: "الرصيد الافتتاحي", href: "/opening", icon: FileSpreadsheet, phase: 2, adminOnly: true },
  { key: "admin.messages", group: "admin", label: "الرسائل", href: "/messages", icon: MessageSquare, phase: 13, adminOnly: true },
  { key: "admin.audit", group: "admin", label: "سجل التعديلات", href: "/audit", icon: FileClock, phase: 1, adminOnly: true },
  { key: "admin.cleanup", group: "admin", label: "تنظيف البيانات", href: "/cleanup", icon: Eraser, phase: 13, adminOnly: true },
  { key: "admin.history", group: "admin", label: "السجل (History)", href: "/history", icon: History, phase: 8 },
] as const satisfies readonly Screen[];

export type ScreenKey = (typeof SCREENS)[number]["key"];

export const SCREEN_KEYS = SCREENS.map((s) => s.key) as ScreenKey[];

const SCREEN_BY_KEY = new Map<string, Screen>(SCREENS.map((s) => [s.key, s]));
export function screenByKey(key: string): Screen | undefined {
  return SCREEN_BY_KEY.get(key);
}
export function screensOf(group: GroupKey): Screen[] {
  return SCREENS.filter((s) => s.group === group);
}

/** حسابي: always visible, never toggled. */
export const ACCOUNT_ITEM = { key: "account", label: "حسابي", href: "/account", icon: User } as const;

/** What the shell renders: one item per visible screen, plus حسابي. */
export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  group?: GroupKey;
  mobile?: boolean;
  sidebar?: boolean;
  /** main menu or the المزيد panel (حسابي has none) */
  placement?: "main" | "more";
};

/** Build the menu from the user's screen keys (each list already ordered), plus حسابي. */
export function navFor(main: readonly string[], more: readonly string[] = [], labels: Record<string, string> = {}): NavItem[] {
  const items: NavItem[] = [];
  for (const [list, placement] of [[main, "main"], [more, "more"]] as const) {
    for (const key of list) {
      const s = screenByKey(key);
      if (s)
        items.push({ key: s.key, label: labels[s.key]?.trim() || s.label, href: s.href, icon: s.icon, group: s.group, mobile: s.mobile, sidebar: true, placement });
    }
  }
  items.push({ ...ACCOUNT_ITEM, label: labels.account?.trim() || ACCOUNT_ITEM.label, mobile: true, sidebar: false });
  return items;
}

/**
 * Mobile bottom bar (V2 A1b: 4 icons with labels). Screens flagged `mobile` come first (شاشتي، عهدتي، بلاغ سريع), then the user's
 * الإدارة screens, then other main screens. With anything left over the bar is 2 screens + المزيد + حسابي,
 * otherwise 3 screens + حسابي. المزيد lists everything not in the bar.
 */
export function bottomBarFor(items: NavItem[]): { bar: NavItem[]; rest: NavItem[] } {
  const screens = items.filter((i) => i.sidebar);
  const main = screens.filter((i) => i.placement === "main");
  const flagged = main.filter((i) => i.mobile);
  const adminGroup = main.filter((i) => !i.mobile && i.group === "admin");
  const others = main.filter((i) => !i.mobile && i.group !== "admin");
  const ordered = [...flagged, ...adminGroup, ...others];
  const take = screens.length > 3 ? 2 : 3;
  const bar = ordered.slice(0, take);
  bar.sort((a, b) => screens.indexOf(a) - screens.indexOf(b));
  const inBar = new Set(bar.map((i) => i.key));
  return { bar, rest: screens.filter((i) => !inBar.has(i.key)) };
}

/** Pages that are not menu screens but still need a title in the mobile top bar. */
const EXTRA_TITLES: { href: string; label: string }[] = [
  { href: "/account", label: "حسابي" },
  { href: "/evaluations/tracking", label: "متابعة التقييم" },
  { href: "/my-project", label: "مشروعي" },
  { href: "/users/new", label: "إضافة مستخدم" },
  { href: "/users", label: "المستخدمون" },
  { href: "/no-access", label: "لا تملك صلاحية" },
];

export function titleForPath(pathname: string, labels: Record<string, string> = {}): string {
  const all = [...SCREENS.map((s) => ({ href: s.href, label: labels[s.key]?.trim() || s.label })), ...EXTRA_TITLES];
  const match = all
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return match?.label ?? "منظومة العمليات";
}

/** Pages with no back button: the landing screens. */
export const ROOT_PATHS = ["/", "/home", "/dashboard"];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

/** The screen a path belongs to (longest matching href). */
export function screenForPath(pathname: string): Screen | undefined {
  return [...SCREENS]
    .filter((s) => pathname === s.href || pathname.startsWith(s.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
