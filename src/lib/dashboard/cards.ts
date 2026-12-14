import {
  Activity,
  Boxes,
  Building2,
  HandPlatter,
  MessageSquareHeart,
  Package,
  Star,
  TriangleAlert,
  Truck,
  Warehouse,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { GroupKey } from "@/lib/nav";

export type Tone = "info" | "warning" | "danger" | "success" | "neutral";

/**
 * One dashboard section card (decision 53). A card is "filled" when its phase adds a loader in
 * src/lib/data/dashboard.ts and lists its tables here for live updates; until then it shows "قريباً · المرحلة N".
 */
export type DashboardCard = {
  key: string;
  title: string;
  icon: LucideIcon;
  /** a manager sees the card if he has عرض in any of these sections (admins see all) */
  sections: GroupKey[];
  adminOnly?: boolean;
  /** screen opened by "عرض الكل" */
  screen: string;
  /** the phase that fills it */
  phase: number;
  /** planned numbers, shown greyed while the card is coming soon */
  metrics: { label: string; tone?: Tone }[];
  /**
   * tables whose changes refresh the dashboard (Realtime). Each table must be added to the
   * supabase_realtime publication in that phase's migration, or the whole channel fails.
   */
  tables: string[];
};

export const DASHBOARD_CARDS: DashboardCard[] = [
  {
    key: "transport",
    title: "النقل والسائقين",
    icon: Truck,
    sections: ["warehouse", "custody"],
    screen: "warehouse.issue",
    phase: 3,
    metrics: [
      { label: "استُلم", tone: "info" },
      { label: "بالطريق", tone: "warning" },
      { label: "سُلّم اليوم", tone: "success" },
      { label: "متأخر", tone: "danger" },
    ],
    tables: ["transfers"],
  },
  {
    key: "warehouse",
    title: "المستودع",
    icon: Warehouse,
    sections: ["warehouse"],
    screen: "warehouse.stock",
    phase: 3,
    metrics: [
      { label: "استلام اليوم", tone: "info" },
      { label: "تسليم اليوم", tone: "success" },
      { label: "فائض مُرجع" },
      { label: "بانتظار التأكيد", tone: "warning" },
    ],
    tables: ["transfers"],
  },
  {
    key: "custody",
    title: "العهدة",
    icon: Package,
    sections: ["custody"],
    screen: "custody.apartments",
    phase: 3,
    metrics: [{ label: "عهد مفتوحة", tone: "warning" }, { label: "عهدة الشقق" }, { label: "نقلات اليوم", tone: "info" }],
    tables: ["transfers", "tasks"],
  },
  {
    key: "tools",
    title: "العدة",
    icon: HandPlatter,
    sections: ["warehouse", "projects"],
    screen: "projects.tools",
    phase: 2,
    metrics: [{ label: "مسلَّمة", tone: "info" }, { label: "في المستودع", tone: "success" }, { label: "تالفة/مفقودة", tone: "danger" }],
    tables: ["transfers", "items"],
  },
  {
    key: "reports",
    title: "البلاغات",
    icon: TriangleAlert,
    sections: ["reports"],
    screen: "reports.list",
    phase: 4,
    metrics: [{ label: "مفتوحة", tone: "warning" }, { label: "متأخرة", tone: "danger" }, { label: "اليوم", tone: "info" }],
    tables: ["incidents"],
  },
  {
    key: "projects",
    title: "المشاريع والشقق",
    icon: Building2,
    sections: ["projects"],
    screen: "projects.list",
    phase: 2,
    metrics: [{ label: "مشاريع نشطة", tone: "info" }, { label: "مباني" }, { label: "شقق" }, { label: "شقق بتجاوز", tone: "danger" }],
    tables: ["projects", "apartments", "material_requests"],
  },
  {
    key: "items",
    title: "المواد والأرصدة",
    icon: Boxes,
    sections: ["projects", "warehouse"],
    screen: "projects.items",
    phase: 2,
    metrics: [{ label: "عدد المواد" }, { label: "مستهلكة", tone: "info" }, { label: "أصول" }, { label: "عدة" }],
    tables: ["items", "transfers", "material_requests"],
  },
  {
    key: "maintenance",
    title: "الصيانة",
    icon: Wrench,
    sections: ["maintenance"],
    screen: "maintenance.inbox",
    phase: 6,
    metrics: [
      { label: "تذاكر جديدة", tone: "info" },
      { label: "غير مسندة", tone: "warning" },
      { label: "قيد التنفيذ" },
      { label: "متأخرة", tone: "danger" },
    ],
    tables: ["maintenance_tickets", "tasks"],
  },
  {
    key: "customers",
    title: "الزبائن",
    icon: MessageSquareHeart,
    sections: ["customers"],
    screen: "customers.ratings",
    phase: 11,
    metrics: [
      { label: "تقييمات جديدة", tone: "info" },
      { label: "غير راضٍ", tone: "danger" },
      { label: "طلبات صيانة", tone: "warning" },
      { label: "شقة غير مطابقة", tone: "warning" },
    ],
    tables: ["customer_feedback", "maintenance_tickets"],
  },
  {
    key: "evaluations",
    title: "التقييم",
    icon: Star,
    sections: ["evaluations"],
    screen: "evaluations.results",
    phase: 7,
    metrics: [{ label: "الدورة الحالية" }, { label: "نسبة الإنجاز", tone: "success" }, { label: "متأخرون", tone: "danger" }],
    tables: ["evaluations", "evaluation_cycles"],
  },
  {
    key: "activity",
    title: "النشاط والحسابات",
    icon: Activity,
    sections: [],
    adminOnly: true,
    screen: "admin.audit",
    phase: 1,
    metrics: [{ label: "نشط", tone: "success" }, { label: "مقفل", tone: "warning" }, { label: "موقوف", tone: "danger" }],
    // account changes are audited, so the admin's audit_log subscription already covers this card
    tables: [],
  },
];

/** Cards a user sees: admins all; others the cards of sections they may view (never admin-only cards). */
export function cardsFor(user: { isAdmin: boolean; permissions: Set<string> }): DashboardCard[] {
  return DASHBOARD_CARDS.filter((c) =>
    user.isAdmin ? true : !c.adminOnly && c.sections.some((s) => user.permissions.has(`${s}.view`)),
  );
}

