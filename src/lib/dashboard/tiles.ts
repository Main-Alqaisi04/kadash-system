import { AlertTriangle, ClipboardList, Clock, PackageMinus, Smile, Truck, Palette, UserPlus, Wrench, ArrowLeftRight, Boxes, FileWarning, type LucideIcon } from "lucide-react";
import type { DashNumbers } from "@/lib/data/dashboard-v3";

export type TileDef = { key: string; label: string; icon: LucideIcon; href: string; value: (n: DashNumbers) => number; tone: (v: number) => "danger" | "warning" | "info" | "success" };
const red = (v: number) => (v ? ("danger" as const) : ("success" as const));
const yellow = (v: number) => (v ? ("warning" as const) : ("success" as const));
const blue = (v: number) => (v ? ("info" as const) : ("success" as const));

/** The tile library: the admin picks which tiles show (تخصيص اللوحة). Every tile opens its page already filtered. */
export const TILES: TileDef[] = [
  { key: "shortages", label: "مواد ناقصة", icon: PackageMinus, href: "/shortages", value: (n) => n.shortages, tone: red },
  { key: "transit", label: "بالطريق", icon: Truck, href: "/transfers", value: (n) => n.transit, tone: yellow },
  { key: "newRequests", label: "طلبات جديدة", icon: ClipboardList, href: "/requests?tab=all&status=approved", value: (n) => n.newRequests, tone: blue },
  { key: "urgentMaintenance", label: "صيانة عاجلة", icon: Wrench, href: "/maintenance?priority=urgent", value: (n) => n.urgentMaintenance, tone: red },
  { key: "newRatings", label: "تقييمات جديدة", icon: Smile, href: "/customers/ratings?unread=1", value: (n) => n.newRatings, tone: blue },
  { key: "maintRequests", label: "طلبات صيانة", icon: Wrench, href: "/customers/requests", value: (n) => n.maintRequests, tone: yellow },
  { key: "designNew", label: "طلبات تصميم جديدة", icon: Palette, href: "/customers/design?status=new", value: (n) => n.designNew, tone: blue },
  { key: "lateMaintenance", label: "بلاغات متأخرة", icon: Clock, href: "/maintenance?late=1", value: (n) => n.lateMaintenance, tone: red },
  { key: "lowStock", label: "مواد قربت تخلص", icon: Boxes, href: "/warehouse/stock?low=1", value: (n) => n.lowStock, tone: red },
  { key: "pendingRegs", label: "طلبات تسجيل", icon: UserPlus, href: "/registrations", value: (n) => n.pendingRegs, tone: yellow },
  { key: "newUsers", label: "تسجيلات جديدة", icon: UserPlus, href: "/users?new=1", value: (n) => n.newUsers, tone: blue },
  { key: "todayTransfers", label: "تحويلات اليوم", icon: ArrowLeftRight, href: "/transfers?today=1", value: (n) => n.todayTransfers, tone: blue },
  { key: "runningMaintenance", label: "صيانة جارية", icon: Wrench, href: "/maintenance?status=in_progress", value: (n) => n.runningMaintenance, tone: blue },
  { key: "approvals", label: "بانتظار الاعتماد", icon: ClipboardList, href: "/requests?tab=approve", value: (n) => n.awaitingApproval + n.closeApprovals, tone: yellow },
  { key: "openReports", label: "بلاغات مفتوحة", icon: FileWarning, href: "/reports", value: (n) => n.openReports, tone: red },
  { key: "newItems", label: "مواد جديدة للمراجعة", icon: AlertTriangle, href: "/items?review=1", value: (n) => n.newItems, tone: yellow },
];
export const DEFAULT_TILES = ["shortages", "transit", "newRequests", "urgentMaintenance"];
