/* eslint-disable @next/next/no-html-link-for-pages -- file downloads, not pages */
import { Suspense } from "react";
import type { Metadata } from "next";
import { Download, FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { AlertsBlock, ApprovalsBlock, EvalTrackerBlock, FeedBlock, KpiRow } from "@/components/dashboard/blocks";
import { CustomizableDashboard, type Block } from "@/components/dashboard/customizable";
import { LateMaintenance, LowStock, NeedsAction, QuickLinks, TodayMovement } from "@/components/dashboard/v3-blocks";
import { getDashNumbers } from "@/lib/data/dashboard-v3";
import { ProjectsByWaste } from "@/components/dashboard/top-strip";
import { WaSummary } from "@/components/dashboard/wa-summary";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { ComingSoonCard, SectionCard, SectionCardSkeleton } from "@/components/dashboard/section-card";
import { ErrorState } from "@/components/common/states";
import { requireScreen, type CurrentUser } from "@/lib/auth";
import { cardsFor, type DashboardCard } from "@/lib/dashboard/cards";
import { DASHBOARD_LOADERS } from "@/lib/data/dashboard";
import { getRoles } from "@/lib/data/admin";
import { screenByKey } from "@/lib/nav";

export const metadata: Metadata = { title: "اللوحة" };

async function FilledCard({ card, user }: { card: DashboardCard; user: CurrentUser }) {
  const href = user.isAdmin || user.access.has(card.screen) ? screenByKey(card.screen)?.href : undefined;
  const data = await DASHBOARD_LOADERS[card.key](user).catch(() => null);
  const title = user.labels[`card.${card.key}`]?.trim() || card.title;
  if (!data) return <ErrorState title={`تعذّر تحميل ${title}`} description="حدّث الصفحة بعد قليل." />;
  return <SectionCard card={{ ...card, title }} data={data} href={href} />;
}

const fallback = <Skeleton className="h-40 w-full rounded-xl" />;

async function AdminRoles() {
  const roles = await getRoles();
  return roles.filter((r) => r.kind !== "admin").map((r) => ({ key: r.key, name: r.name_ar }));
}

export default async function DashboardPage() {
  const user = await requireScreen("admin.dashboard");
  const cards = cardsFor(user);
  const t = (key: string, d: string) => user.labels[`card.${key}`]?.trim() || d;
  // Admins hear every change through audit_log; each filled card also lists its own tables.
  const tables = [
    ...(user.isAdmin ? ["audit_log"] : ["notifications"]),
    "tasks", "close_approvals", "incidents", "material_requests", "customer_feedback", "maintenance_tickets",
    ...cards.filter((c) => DASHBOARD_LOADERS[c.key]).flatMap((c) => c.tables),
  ];

  const blocks: Block[] = [
    { key: "v3.numbers", title: "الأرقام", span: "full", node: null },
    { key: "v3.todo", title: "بدها إجراء منك", span: "full", node: <Suspense fallback={fallback}><NeedsAction /></Suspense> },
    { key: "v3.today", title: "حركة اليوم", span: "half", node: <Suspense fallback={fallback}><TodayMovement /></Suspense> },
    { key: "v3.late", title: "بلاغات صيانة متأخرة", span: "half", node: <Suspense fallback={fallback}><LateMaintenance /></Suspense> },
    { key: "v3.low", title: "مواد قربت تخلص", span: "half", node: <Suspense fallback={fallback}><LowStock /></Suspense> },
    { key: "v3.links", title: "روابط سريعة", span: "full", node: <QuickLinks /> },
    { key: "kpi", title: t("kpi", "الأرقام العلوية"), span: "full", node: <Suspense fallback={<Skeleton className="h-28 w-full rounded-xl" />}><KpiRow /></Suspense> },
    { key: "feed", title: t("feed", "نبض الشركة - الحركات اللحظية"), span: "half", node: <Suspense fallback={fallback}><FeedBlock user={user} title={t("feed", "نبض الشركة - الحركات اللحظية")} /></Suspense> },
    { key: "alerts", title: t("alerts", "تنبيهات تجاوز الاستهلاك"), span: "half", node: <Suspense fallback={fallback}><AlertsBlock title={t("alerts", "تنبيهات تجاوز الاستهلاك والتحذيرات (أحمر وأصفر)")} /></Suspense> },
    { key: "approvals", title: t("approvals", "طلبات بانتظار الاعتماد الإجباري"), span: "half", node: <Suspense fallback={fallback}><ApprovalsBlock title={t("approvals", "طلبات بانتظار الاعتماد الإجباري")} /></Suspense> },
    { key: "eval", title: t("eval", "متابعة التقييم"), span: "half", node: <Suspense fallback={fallback}><EvalTrackerBlock title={t("eval", "متابعة التقييم")} /></Suspense> },
    { key: "waste", title: t("waste", "المشاريع حسب لون الهدر"), span: "full", node: <Suspense fallback={null}><ProjectsByWaste /></Suspense> },
    ...cards.map((card): Block => ({
      key: `card.${card.key}`,
      title: card.title,
      span: "third",
      node: DASHBOARD_LOADERS[card.key] ? (
        <Suspense fallback={<SectionCardSkeleton card={card} />}>
          <FilledCard card={card} user={user} />
        </Suspense>
      ) : (
        <ComingSoonCard card={card} />
      ),
    })),
  ];
  const layoutOwn = Object.keys(user.prefs.dashboard).length > 0;
  // V3 default for anyone who never customised and has no role default: the 4 numbers + "needs action" on top, نبض الشركة collapsed,
  // and everything else hidden (reachable through "تخصيص اللوحة" or the quick links). Saved layouts are untouched.
  const hasRoleDefault = Object.keys(user.dashDefault ?? {}).length > 0;
  const SHOWN = ["v3.numbers", "v3.todo", "v3.today", "v3.late", "v3.low", "v3.links", "feed"];
  const v3Default = { order: SHOWN, hidden: blocks.map((b) => b.key).filter((k) => !SHOWN.includes(k)), collapsed: ["feed"], bottom: [] };
  const [roles, numbers] = await Promise.all([user.isAdmin ? AdminRoles() : Promise.resolve(undefined), getDashNumbers()]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">{user.labels["screen.dashboard"]?.trim() || "لوحة التحكم"}</h1>
          <p className="text-muted-foreground">{user.isAdmin ? "ملخص كل أقسام الشركة" : "ملخص أقسامك وفريقك"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LiveRefresh tables={tables} />
          <a href="/api/dashboard/export?format=xlsx" className={buttonVariants({ variant: "success" })}>
            <Download className="size-5" />
            تصدير Excel
          </a>
          <a href="/api/dashboard/export?format=pdf" target="_blank" rel="noopener" className={buttonVariants({ variant: "default" })}>
            <FileText className="size-5" />
            تصدير PDF
          </a>
          <Suspense fallback={null}>
            <WaSummary />
          </Suspense>
        </div>
      </div>
      <CustomizableDashboard blocks={blocks} initial={layoutOwn ? user.prefs.dashboard : hasRoleDefault ? user.dashDefault : v3Default} hasOwn={layoutOwn} roles={roles} numbers={numbers} />
    </>
  );
}
