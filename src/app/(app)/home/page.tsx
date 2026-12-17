import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Bell, CalendarClock, MessageSquare, ClipboardCheck, PackageCheck, Star, TriangleAlert, Wrench, type LucideIcon } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { SectionCard } from "@/components/common/kit";
import { StatusBadge, type StatusTone } from "@/components/common/status-badge";
import { TaskList } from "@/components/custody/task-list";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { myMessages } from "@/lib/data/messages";
import { CustodySummary, DriverTiles, WarehouseTiles, WorkerTiles, type HomeKind } from "./kind-blocks";
import { listEvaluations } from "@/lib/data/evaluations";
import { MessageCard } from "./message-card";
import { formatRelative } from "@/lib/format";
import { holdersOfUser } from "@/lib/data/stock";
import { getHolderStocks, getMyTasks, getReceivers, type TaskRow } from "@/lib/data/transfers";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "شاشتي" };

type Group = { key: string; title: string; icon: LucideIcon; tone: StatusTone; test: (t: TaskRow) => boolean };

// Sections in order of urgency; a task shows in the first section that matches it.
const GROUPS: Group[] = [
  { key: "late", title: "متأخر: يحتاج تحركاً الآن", icon: TriangleAlert, tone: "danger", test: (t) => t.sla === "late" },
  { key: "approval", title: "بانتظار اعتمادك", icon: ClipboardCheck, tone: "warning", test: (t) => t.type === "approval" },
  { key: "handover", title: "استلام وتسليم وعهدة", icon: PackageCheck, tone: "info", test: (t) => ["receive", "deliver", "return", "request"].includes(t.type) },
  { key: "maintenance", title: "صيانة", icon: Wrench, tone: "info", test: (t) => t.type === "maintenance" },
  { key: "evaluation", title: "تقييمات تنتظرك", icon: Star, tone: "info", test: (t) => t.type === "evaluation" },
  { key: "incident", title: "بلاغات وتنبيهات", icon: TriangleAlert, tone: "warning", test: () => true },
];

async function Body({ userId, access, isAdmin, roleKeys }: { userId: string; access: Set<string>; isAdmin: boolean; roleKeys: string[] }) {
  // which kind of employee: a driver sees his own custody only; warehouse staff get the warehouse actions; everyone else a personal dashboard
  const kind: HomeKind = roleKeys.some((k) => ["driver", "driver_secondary"].includes(k)) ? "driver" : !isAdmin && (access.has("warehouse.issue") || access.has("warehouse.receive")) ? "warehouse" : "worker";
  const supabase = await createClient();
  const [tasks, holders, receivers, messages, { data: notes }] = await Promise.all([
    getMyTasks(userId),
    holdersOfUser(userId),
    getReceivers(),
    myMessages(userId, 6),
    supabase.from("notifications").select("id, severity, title, body, link, created_at").eq("user_id", userId).is("read_at", null).order("created_at", { ascending: false }).limit(5),
  ]);
  const stocks = await getHolderStocks(holders);
  const head = { count: "exact", head: true } as const;
  // one small count per kind (only the ones this kind shows)
  const [newRequests, inTransit, evalLatest] = await Promise.all([
    kind === "warehouse" ? supabase.from("material_requests").select("id", head).eq("status", "approved").then((r) => r.count ?? 0) : 0,
    kind === "driver" ? supabase.from("transfers").select("id", head).eq("status", "pending").eq("created_by", userId).then((r) => r.count ?? 0) : 0,
    kind === "worker" && access.has("evaluations.mine") && !tasks.some((t) => t.type === "evaluation")
      ? listEvaluations({ employeeId: userId }).then((rows) => { const e = rows.find((x) => x.finalScore != null); return e ? { name: e.cycleName, score: e.finalScore } : null; })
      : null,
  ]);
  const custodyItems = stocks.reduce((n, h) => n + h.options.length, 0);

  const taken = new Set<string>();
  const sections = GROUPS.map((g) => {
    const list = tasks.filter((t) => !taken.has(t.id) && g.test(t));
    list.forEach((t) => taken.add(t.id));
    return { ...g, list };
  }).filter((s) => s.list.length);

  const count = (sla: TaskRow["sla"]) => tasks.filter((t) => t.sla === sla).length;
  const pendingReceive = tasks.filter((t) => t.type === "receive").length;

  return (
    <div className="space-y-4">
      {kind === "warehouse" && <WarehouseTiles access={access} isAdmin={isAdmin} pendingReceive={pendingReceive} newRequests={newRequests} />}
      {kind === "driver" && <DriverTiles access={access} isAdmin={isAdmin} pendingReceive={pendingReceive} inTransit={inTransit} />}
      {kind === "worker" && <WorkerTiles access={access} isAdmin={isAdmin} pendingReceive={pendingReceive} holdsCustody={custodyItems > 0} evalWaiting={tasks.filter((t) => t.type === "evaluation").length} evalLatest={evalLatest} />}
      {kind !== "warehouse" && <CustodySummary items={custodyItems} holders={stocks.filter((h) => h.options.length).length} />}

      {messages.length > 0 && (
        <div id="messages">
          <SectionCard title="رسائل من الإدارة" icon={MessageSquare} tone="info" count={messages.filter((m) => !m.readAt).length || undefined}>
            <ul className="space-y-2">
              {messages.slice(0, 2).map((m) => (
                <MessageCard key={m.id} m={m} />
              ))}
            </ul>
          </SectionCard>
        </div>
      )}

      {tasks.length > 0 && (
        <div className="grid grid-cols-3 gap-2" aria-label="ملخص المهام">
          {([["late", "متأخر", "danger"], ["pending", "معلق", "warning"], ["new", "جديد", "info"]] as const).map(([k, label, tone]) => (
            <div key={k} className="rounded-xl border bg-card p-3 text-center shadow-card">
              <p className={`text-3xl font-bold tabular-nums ${tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : "text-info"}`}>{count(k)}</p>
              <p className="text-sm text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>
      )}

      {sections.map((s) => (
        <div key={s.key} id={s.key}>
          <SectionCard title={s.title} icon={s.icon} tone={s.tone} count={s.list.length} className="border-0 bg-transparent shadow-none [&>div]:p-0 [&>header]:px-0">
            <TaskList tasks={s.list} holders={stocks} receivers={receivers} />
          </SectionCard>
        </div>
      ))}

      {(notes?.length ?? 0) > 0 && (
        <SectionCard
          title="رسائل وتنبيهات"
          icon={Bell}
          tone="info"
          count={notes!.length}
          action={<Link href="/notifications" className="text-sm font-medium text-primary underline">عرض الكل</Link>}
        >
          <ul className="space-y-2">
            {notes!.map((n) => (
              <li key={n.id} className="rounded-lg border bg-background p-3">
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge tone={n.severity === "urgent" ? "danger" : "info"}>{n.severity === "urgent" ? "عاجل" : "جديد"}</StatusBadge>
                  <span className="flex items-center gap-1 text-sm text-muted-foreground" suppressHydrationWarning>
                    <CalendarClock className="size-4" />
                    {formatRelative(n.created_at)}
                  </span>
                </div>
                <p className="mt-2 font-bold">{n.title}</p>
                {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
                {n.link && <Link href={n.link} className="mt-1 inline-block text-primary underline">فتح</Link>}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {!tasks.length && !notes?.length && !messages.length && <EmptyState title="لا يوجد شيء بانتظارك الآن ✓" description="تظهر هنا مهامك ورسائلك وتقييماتك وتنبيهاتك عند وصولها." />}
    </div>
  );
}

export default async function HomePage() {
  const user = await requireScreen("tasks.mine");
  return (
    <>
      <PageHeader title="شاشتي" description="كل ما ينتظرك في مكان واحد، مرتباً بالأهم." />
      <div className="mb-3">
        <LiveRefresh tables={["tasks", "transfers", "notifications", "message_recipients"]} />
      </div>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <Body userId={user.id} access={user.access} isAdmin={user.isAdmin} roleKeys={user.roleKeys} />
      </Suspense>
    </>
  );
}
