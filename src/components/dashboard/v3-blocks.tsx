import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronLeft, ClipboardList, PackagePlus, Smile, Star, UserPlus, Wrench, FileBarChart, Boxes, type LucideIcon } from "lucide-react";
import { ShortageQuick } from "@/components/dashboard/shortage-quick";
import { getDashNumbers, getLowStock } from "@/lib/data/dashboard-v3";
import { listShortages } from "@/lib/data/shortages";
import { getRecentTransfers } from "@/lib/data/transfers";
import { createClient } from "@/lib/supabase/server";
import { formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE = {
  danger: "border-danger/40 bg-danger/10 text-danger",
  warning: "border-warning/50 bg-warning/15 text-[color-mix(in_oklch,var(--warning),black_30%)]",
  info: "border-primary/30 bg-primary-soft text-primary",
  success: "border-success/40 bg-success/10 text-success",
} as const;

/** "بدها إجراء منك": what waits for the admin, with direct buttons on each shortage; empty = all clear. */
export async function NeedsAction() {
  const [n, open] = await Promise.all([getDashNumbers(), listShortages("open")]);
  const rows = [
    { label: "طلبات مواد بانتظار اعتمادك", value: n.awaitingApproval, icon: CheckCircle2, tone: "warning" as const, href: "/requests?tab=approve" },
    { label: "إغلاقات بانتظار اعتمادك", value: n.closeApprovals, icon: CheckCircle2, tone: "warning" as const, href: "/team" },
    { label: "طلبات تسجيل بانتظار موافقتك", value: n.pendingRegs, icon: UserPlus, tone: "warning" as const, href: "/registrations" },
    { label: "تسجيلات جديدة (٧ أيام)", value: n.newUsers, icon: UserPlus, tone: "info" as const, href: "/users?new=1" },
    { label: "مواد جديدة بحاجة مراجعة", value: n.newItems, icon: PackagePlus, tone: "warning" as const, href: "/items?review=1" },
    { label: "طلبات مواد جاهزة للتسليم", value: n.newRequests, icon: ClipboardList, tone: "info" as const, href: "/requests?tab=all&status=approved" },
  ].filter((r) => r.value > 0);
  return (
    <section aria-label="بدها إجراء منك" className="space-y-2 rounded-xl border bg-card p-3 shadow-card">
      <h2 className="text-base font-bold">بدها إجراء منك</h2>
      {open.length > 0 && <ShortageQuick rows={open.slice(0, 5).map((r) => ({ id: r.id, item: r.itemName, qty: r.qty, unit: r.unit, sender: r.sender, receiver: r.receiver, senderUser: r.senderUser }))} total={open.length} />}
      {rows.length > 0 && (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.label}>
              <Link href={r.href} className={cn("flex min-h-12 items-center gap-2.5 rounded-lg border-2 px-3 py-2", TONE[r.tone])}>
                <r.icon className="size-4 shrink-0" aria-hidden />
                <span className="flex-1 text-[15px] font-bold">{r.label}</span>
                <span className="text-lg font-bold tabular-nums">{formatNumber(r.value)}</span>
                <ChevronLeft className="size-4" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!rows.length && !open.length && (
        <p className="flex items-center gap-2 rounded-lg bg-success/10 p-3 font-bold text-success"><CheckCircle2 className="size-5" aria-hidden />لا شيء ينتظرك الآن</p>
      )}
    </section>
  );
}

/** Today's movement: who delivered what to whom (the latest 8 of today). */
export async function TodayMovement() {
  const rows = (await getRecentTransfers(["issue", "handover", "return"], ["pending", "confirmed", "partial", "rejected"], 30)).filter((r) => r.at && new Date(r.at).toDateString() === new Date().toDateString()).slice(0, 8);
  return (
    <section aria-label="حركة اليوم" className="rounded-xl border bg-card p-3 shadow-card">
      <div className="mb-1.5 flex items-center justify-between">
        <h2 className="text-base font-bold">حركة اليوم</h2>
        <Link href="/transfers?today=1" className="text-sm font-medium text-primary">عرض الكل</Link>
      </div>
      {!rows.length ? <p className="py-2 text-center text-muted-foreground">لا حركة اليوم بعد</p> : (
        <ul className="divide-y">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/transfers/${r.id}`} className="flex items-center gap-2 py-2 hover:bg-muted/40">
                <span className="min-w-0 flex-1 text-[15px] leading-snug">
                  <b>{r.from ?? "—"}</b> ← {r.to ?? "—"}
                  <span className="block truncate text-sm text-muted-foreground">{r.lines.map((l) => `${l.name} ${formatNumber(l.qty)}`).join("، ")}</span>
                </span>
                {r.at && <time className="shrink-0 text-xs text-muted-foreground" suppressHydrationWarning>{formatRelative(r.at)}</time>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Late maintenance reports (past their target time, still open). */
export async function LateMaintenance() {
  const s = await createClient();
  const { data } = await s.from("maintenance_tickets").select("id, ticket_no, problem_type, due_at, status").is("hidden_at", null).lt("due_at", new Date().toISOString()).in("status", ["new", "assigned", "in_progress"]).order("due_at").limit(5);
  return (
    <section aria-label="بلاغات صيانة متأخرة" className="rounded-xl border bg-card p-3 shadow-card">
      <div className="mb-1.5 flex items-center justify-between">
        <h2 className="text-base font-bold">بلاغات صيانة متأخرة</h2>
        <Link href="/maintenance?late=1" className="text-sm font-medium text-primary">عرض الكل</Link>
      </div>
      {!data?.length ? <p className="flex items-center gap-2 py-2 text-success"><CheckCircle2 className="size-4" />لا يوجد تأخير</p> : (
        <ul className="divide-y">
          {data.map((t) => (
            <li key={t.id}>
              <Link href={`/maintenance/${t.id}`} className="flex items-center gap-2 py-2 hover:bg-muted/40">
                <Wrench className="size-4 shrink-0 text-danger" aria-hidden />
                <span className="flex-1 text-[15px]">{t.ticket_no} · {t.problem_type}</span>
                <time className="text-xs text-danger" suppressHydrationWarning>متأخر {t.due_at ? formatRelative(t.due_at) : ""}</time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Items under the minimum the admin set (items.min_qty); the warehouse balance is read from the ledger. */
export async function LowStock() {
  const rows = (await getLowStock()).slice(0, 6);
  return (
    <section aria-label="مواد قربت تخلص" className="rounded-xl border bg-card p-3 shadow-card">
      <div className="mb-1.5 flex items-center justify-between">
        <h2 className="text-base font-bold">مواد قربت تخلص</h2>
        <Link href="/warehouse/stock?low=1" className="text-sm font-medium text-primary">عرض الكل</Link>
      </div>
      {!rows.length ? <p className="py-2 text-muted-foreground">لا مواد تحت الحد الأدنى. (حدّد الحد الأدنى من تعديل المادة.)</p> : (
        <ul className="divide-y">
          {rows.map((r) => (
            <li key={r.itemId} className="flex items-center gap-2 py-2">
              <Boxes className="size-4 shrink-0 text-danger" aria-hidden />
              <span className="flex-1 text-[15px]">{r.name}</span>
              <span className="font-bold text-danger tabular-nums">{formatNumber(r.qty)}</span>
              <span className="text-sm text-muted-foreground">/ {formatNumber(r.min)} {r.unit}</span>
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
    { label: "التقييمات", icon: Star, href: "/evaluations/tracking" },
    { label: "تنبيهات الاستهلاك", icon: AlertTriangle, href: "/requests?tab=all" },
    { label: "البلاغات", icon: FileBarChart, href: "/reports" },
    { label: "تقييمات الزبائن", icon: Smile, href: "/customers/ratings" },
  ];
  return (
    <ul className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="روابط سريعة">
      {links.map((l) => (
        <li key={l.href + l.label}>
          <Link href={l.href} className="flex min-h-12 items-center gap-2 rounded-lg border bg-card px-3 py-2 text-[15px] font-medium hover:bg-muted">
            <l.icon className="size-4 shrink-0 text-primary" aria-hidden />
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
