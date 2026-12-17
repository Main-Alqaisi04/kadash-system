import { EvalTracker } from "@/components/dashboard/eval-tracker";
import { getTrackedCycles } from "@/lib/data/eval-tracking";
import Link from "next/link";
import { Activity, AlertTriangle, CheckCircle2, ClipboardList, ListChecks, Package, Star, ThumbsUp, TriangleAlert, Truck, Wrench, type LucideIcon } from "lucide-react";
import { CloseApprovalButtons } from "@/components/team/close-approval-buttons";
import { IconTile, KpiCard, SectionCard } from "@/components/common/kit";
import { StatusBadge, type StatusTone } from "@/components/common/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { describe } from "@/lib/audit-format";
import type { CurrentUser } from "@/lib/auth";
import { getAudit, getNames, listUsers } from "@/lib/data/admin";
import { getKpis } from "@/lib/data/kpis";
import { listRequests } from "@/lib/data/waste";
import { formatNumber, formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

/** Top row of 5 KPI cards (design-refs/04). */
export async function KpiRow() {
  const k = await getKpis();
  const pct = k.satisfiedPct;
  const pctTone: StatusTone = pct == null ? "neutral" : pct >= 80 ? "success" : pct >= 60 ? "warning" : "danger";
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" data-testid="top-numbers">
      <KpiCard label="الطلبات المعلقة" value={formatNumber(k.pending)} icon={ClipboardList} tone={k.pending ? "info" : "success"} href="/home" />
      <KpiCard label="الحالات الحرجة / تجاوز الاستهلاك" value={formatNumber(k.critical)} suffix={k.critical ? "(أحمر)" : undefined} icon={AlertTriangle} tone={k.critical ? "danger" : "success"} href="/reports" />
      <KpiCard label="مهام الصيانة الجارية" value={formatNumber(k.maintenance)} icon={Wrench} tone={k.maintenance ? "info" : "neutral"} href="/maintenance" />
      <KpiCard label="طلبات بانتظار الاعتماد" value={formatNumber(k.approvals)} icon={CheckCircle2} tone={k.approvals ? "warning" : "success"} href="/team" />
      <KpiCard label="تقييمات الزبائن" value={pct == null ? "—" : formatNumber(pct)} suffix={pct == null ? undefined : "%"} icon={ThumbsUp} tone={pctTone} href="/customers/ratings" />
    </div>
  );
}

const NOISY = new Set(["tasks", "transfer_lines", "ticket_events", "notifications", "user_prefs", "sla_marks", "message_recipients"]);

const TABLE_UI: Record<string, { icon: LucideIcon; tone: StatusTone; pill: string }> = {
  transfers: { icon: Truck, tone: "warning", pill: "حركة عهدة" },
  incidents: { icon: TriangleAlert, tone: "danger", pill: "بلاغ" },
  material_requests: { icon: ListChecks, tone: "warning", pill: "طلب مواد" },
  maintenance_tickets: { icon: Wrench, tone: "info", pill: "صيانة" },
  items: { icon: Package, tone: "neutral", pill: "مواد" },
};

/** نبض الشركة: icon tile + sentence + time + pill. The admin sees every change; others their latest notifications. */
export async function FeedBlock({ user, title = "نبض الشركة - الحركات اللحظية" }: { user: CurrentUser; title?: string }) {
  type Item = { id: string; text: string; at: string; table?: string };
  let items: Item[] = [];
  if (user.isAdmin) {
    const users = await listUsers();
    const [rows, names] = await Promise.all([getAudit({ hideSystem: true, limit: 40 }), getNames(users)]);
    // bookkeeping tables (task and line rows) repeat what the document itself says: hide them from the pulse
    items = rows.filter((r) => !NOISY.has(r.table_name)).slice(0, 8).map((r) => ({ id: r.id, table: r.table_name, text: `${r.actor_id ? (names.users[r.actor_id] ?? "مستخدم") : "النظام"}: ${describe(r, names)}`, at: r.created_at }));
  } else {
    const supabase = await createClient();
    const { data } = await supabase.from("notifications").select("id, title, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(8);
    items = (data ?? []).map((n) => ({ id: n.id, text: n.title, at: n.created_at }));
  }
  return (
    <SectionCard title={title} icon={Activity} tone="success" className="h-full" data-testid="live-feed">
      {items.length ? (
        <ul className="divide-y" data-testid="live-feed-list">
          {items.map((i) => {
            const ui = (i.table && TABLE_UI[i.table]) || { icon: Activity, tone: "neutral" as StatusTone, pill: "تحديث" };
            return (
              <li key={i.id} className="flex items-center gap-3 py-3">
                <IconTile icon={ui.icon} tone={ui.tone} className="size-11" />
                <div className="min-w-0 flex-1">
                  <p className="leading-snug">{i.text}</p>
                  <p className="text-sm text-muted-foreground" suppressHydrationWarning>{formatRelative(i.at)}</p>
                </div>
                <StatusBadge tone={ui.tone} className="hidden sm:inline-flex">{ui.pill}</StatusBadge>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted-foreground">لا توجد حركات بعد.</p>
      )}
    </SectionCard>
  );
}

/** تنبيهات تجاوز الاستهلاك: red alert cards first, then yellow. */
export async function AlertsBlock({ title = "تنبيهات تجاوز الاستهلاك والتحذيرات (أحمر وأصفر)" }: { title?: string }) {
  const rows = (await listRequests())
    .filter((r) => (r.color === "red" || r.color === "yellow") && !["rejected", "cancelled"].includes(r.status))
    .sort((a, b) => Number(b.color === "red") - Number(a.color === "red"))
    .slice(0, 5);
  return (
    <SectionCard title={title} icon={AlertTriangle} tone="danger" className="h-full">
      {rows.length ? (
        <ul className="space-y-3">
          {rows.map((r) => {
            const line = r.lines.find((l) => l.color === r.color) ?? r.lines[0];
            const red = r.color === "red";
            return (
              <li key={r.id}>
                <Link href={`/requests/${r.id}`} className={cn("flex items-start gap-3 rounded-xl border p-3", red ? "border-danger/40 bg-danger/8" : "border-warning/50 bg-warning/10")}>
                  <AlertTriangle className={cn("mt-0.5 size-6 shrink-0", red ? "text-danger" : "text-warning")} />
                  <span className="min-w-0 leading-snug">
                    <b className={red ? "text-danger" : "text-warning"}>{red ? "تنبيه أحمر" : "تنبيه أصفر"}: </b>
                    {r.label}
                    {line && (
                      <>
                        {" "}
                        - طلب {formatNumber(line.qty)} {line.unitName} {line.itemName}
                        {line.expected != null && <> (الحد {formatNumber(line.expected)})</>}
                        {line.pct != null && <> - {red ? "تجاوز" : "قرب من"} {formatNumber(Math.round(line.pct))}%</>}
                      </>
                    )}
                    {red && " - مطلوب مراجعة"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted-foreground">لا توجد تنبيهات ✓</p>
      )}
    </SectionCard>
  );
}

const OP_LABEL: Record<string, string> = { return: "إغلاق عملية", incident: "إغلاق بلاغ", maintenance: "إغلاق تذكرة صيانة" };

/** طلبات بانتظار الاعتماد الإجباري: table with تفاصيل / اعتماد وإغلاق. */
export async function ApprovalsBlock({ title = "طلبات بانتظار الاعتماد الإجباري" }: { title?: string }) {
  const supabase = await createClient();
  const [{ data: closes }, { data: reqs }] = await Promise.all([
    supabase.from("close_approvals").select("id, op, ref_table, ref_id, ref_label, created_at, users:requested_by(full_name)").eq("status", "pending").order("created_at").limit(5),
    supabase.from("material_requests").select("id, doc_no, requester_name, created_at, projects(name)").eq("status", "pending_approval").order("created_at").limit(5),
  ]);
  type CloseRow = { id: string; op: string; ref_table: string; ref_id: string; ref_label: string | null; created_at: string; users: { full_name: string } | null };
  const closeRows = (closes ?? []) as unknown as CloseRow[];
  const reqRows = (reqs ?? []) as unknown as { id: string; doc_no: string; requester_name: string | null; created_at: string; projects: { name: string } | null }[];
  const empty = !closeRows.length && !reqRows.length;
  return (
    <SectionCard title={title} icon={CheckCircle2} tone="warning" count={closeRows.length + reqRows.length || undefined} className="h-full">
      {empty ? (
        <p className="text-muted-foreground">لا توجد طلبات بانتظار الاعتماد ✓</p>
      ) : (
        <ul className="divide-y">
          {closeRows.map((c) => (
            <li key={c.id} className="space-y-2 py-3">
              <p className="font-bold">
                {OP_LABEL[c.op] ?? c.op} <span className="font-normal text-muted-foreground">· {c.ref_label ?? ""}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                من {c.users?.full_name ?? "—"} · <span suppressHydrationWarning>{formatRelative(c.created_at)}</span>
              </p>
              <CloseApprovalButtons id={c.id} />
            </li>
          ))}
          {reqRows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="font-bold">طلب مواد {r.doc_no}</p>
                <p className="text-sm text-muted-foreground">
                  {r.projects?.name ?? ""} · {r.requester_name ?? ""}
                </p>
              </div>
              <Link href={`/requests/${r.id}`} className={buttonVariants({ variant: "outline" })}>
                تفاصيل
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

/** متابعة التقييم: every open form (small selector by short name/number), stages with check marks. */
export async function EvalTrackerBlock({ title = "متابعة التقييم" }: { title?: string }) {
  return <EvalTracker cycles={await getTrackedCycles()} title={title} />;
}
