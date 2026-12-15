import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronLeft, ClipboardList, PackageMinus, Smile, Star, Truck, Wrench, FileBarChart, type LucideIcon } from "lucide-react";
import { getDashNumbers } from "@/lib/data/dashboard-v3";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE = {
  danger: "border-danger/40 bg-danger/10 text-danger",
  warning: "border-warning/50 bg-warning/15 text-[color-mix(in_oklch,var(--warning),black_30%)]",
  info: "border-primary/30 bg-primary-soft text-primary",
  success: "border-success/40 bg-success/10 text-success",
} as const;

/** V3 R1-G: four big numbers, each with its icon and word. The colour follows the fixed status meaning. */
export async function FourNumbers() {
  const n = await getDashNumbers();
  const cards: { label: string; value: number; icon: LucideIcon; tone: keyof typeof TONE; href: string }[] = [
    { label: "مواد ناقصة", value: n.shortages, icon: PackageMinus, tone: n.shortages ? "danger" : "success", href: "/shortages" },
    { label: "بالطريق", value: n.transit, icon: Truck, tone: n.transit ? "warning" : "success", href: "/transfers" },
    { label: "صيانة عاجلة", value: n.urgentMaintenance, icon: Wrench, tone: n.urgentMaintenance ? "danger" : "success", href: "/maintenance" },
    { label: "طلبات جديدة", value: n.newRequests, icon: ClipboardList, tone: n.newRequests ? "info" : "success", href: "/requests?tab=all" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="four-numbers">
      {cards.map((c) => (
        <Link key={c.label} href={c.href} className={cn("flex min-h-28 flex-col justify-between rounded-xl border-2 p-4", TONE[c.tone])}>
          <span className="flex items-center gap-2 text-base font-bold">
            <c.icon className="size-5 shrink-0" aria-hidden />
            {c.label}
          </span>
          <span className="text-4xl font-bold tabular-nums">{formatNumber(c.value)}</span>
        </Link>
      ))}
    </div>
  );
}

/** "بحاجة لإجراء": only what waits for the admin, one row each with a count and where to act. Empty = all clear. */
export async function NeedsAction() {
  const n = await getDashNumbers();
  const rows = [
    { label: "مواد ناقصة تنتظر الإغلاق", value: n.shortages, icon: PackageMinus, tone: "danger" as const, href: "/shortages" },
    { label: "طلبات مواد بانتظار اعتمادك", value: n.awaitingApproval, icon: CheckCircle2, tone: "warning" as const, href: "/requests?tab=approve" },
    { label: "إغلاقات بانتظار اعتمادك", value: n.closeApprovals, icon: CheckCircle2, tone: "warning" as const, href: "/team" },
    { label: "صيانة عاجلة", value: n.urgentMaintenance, icon: AlertTriangle, tone: "danger" as const, href: "/maintenance" },
    { label: "طلبات مواد جديدة بانتظار التسليم", value: n.newRequests, icon: ClipboardList, tone: "info" as const, href: "/requests?tab=all" },
  ].filter((r) => r.value > 0);
  return (
    <section aria-label="بحاجة لإجراء" className="space-y-2 rounded-xl border bg-card p-4 shadow-card">
      <h2 className="text-lg font-bold">بحاجة لإجراء</h2>
      {!rows.length ? (
        <p className="flex items-center gap-2 rounded-lg bg-success/10 p-3 font-bold text-success"><CheckCircle2 className="size-5" aria-hidden />لا شيء ينتظرك الآن</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.label}>
              <Link href={r.href} className={cn("flex min-h-14 items-center gap-3 rounded-lg border-2 p-3", TONE[r.tone])}>
                <r.icon className="size-5 shrink-0" aria-hidden />
                <span className="flex-1 font-bold">{r.label}</span>
                <span className="text-xl font-bold tabular-nums">{formatNumber(r.value)}</span>
                <ChevronLeft className="size-5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Evaluations, consumption alerts and reports are one tap away instead of taking space on the first screen. */
export function QuickLinks() {
  const links: { label: string; icon: LucideIcon; href: string }[] = [
    { label: "التقييمات", icon: Star, href: "/evaluations" },
    { label: "تنبيهات الاستهلاك", icon: AlertTriangle, href: "/requests?tab=all" },
    { label: "البلاغات", icon: FileBarChart, href: "/reports" },
    { label: "تقييمات الزبائن", icon: Smile, href: "/customers/ratings" },
  ];
  return (
    <ul className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="روابط سريعة">
      {links.map((l) => (
        <li key={l.href + l.label}>
          <Link href={l.href} className="flex min-h-14 items-center gap-2 rounded-lg border bg-card p-3 font-medium hover:bg-muted">
            <l.icon className="size-5 shrink-0 text-primary" aria-hidden />
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
