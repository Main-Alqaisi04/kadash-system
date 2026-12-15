import { Bell, ClipboardCheck, Hammer, MessageSquare, PackageMinus, PackageSearch, Repeat, ShieldCheck, Smile, Star, type LucideIcon } from "lucide-react";

/** Notification categories (V2 C1): label, icon and a fixed status colour. Kept in step with _notif_category() in 0026. */
export type NotifCategory = "evaluation" | "request" | "approval" | "damage" | "lost" | "shortage" | "feedback" | "message" | "transfer" | "general";

export const NOTIF_CATEGORIES: { key: NotifCategory; label: string; icon: LucideIcon; tone: "danger" | "warning" | "success" | "info" | "neutral" }[] = [
  { key: "transfer", label: "استلام وتسليم", icon: Repeat, tone: "info" },
  { key: "request", label: "طلبات", icon: ClipboardCheck, tone: "warning" },
  { key: "approval", label: "اعتماد", icon: ShieldCheck, tone: "warning" },
  { key: "shortage", label: "نقص", icon: PackageMinus, tone: "danger" },
  { key: "damage", label: "تلف", icon: Hammer, tone: "danger" },
  { key: "lost", label: "فاقد", icon: PackageSearch, tone: "danger" },
  { key: "evaluation", label: "فورم تقييم موظف", icon: Star, tone: "info" },
  { key: "feedback", label: "تقييمات الزبائن", icon: Smile, tone: "success" },
  { key: "message", label: "رسائل", icon: MessageSquare, tone: "info" },
  { key: "general", label: "أخرى", icon: Bell, tone: "neutral" },
];

export const categoryOf = (key: string) => NOTIF_CATEGORIES.find((c) => c.key === key) ?? NOTIF_CATEGORIES[NOTIF_CATEGORIES.length - 1];

export const TONE_CLASS = {
  danger: "bg-danger/10 text-danger border-danger/30",
  warning: "bg-warning/15 text-[color-mix(in_oklch,var(--warning),black_30%)] border-warning/40",
  success: "bg-success/10 text-success border-success/30",
  info: "bg-primary-soft text-primary border-primary/30",
  neutral: "bg-muted text-muted-foreground border-border",
} as const;
