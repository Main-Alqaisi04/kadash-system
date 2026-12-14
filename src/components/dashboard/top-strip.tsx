import { getNames, getAudit, listUsers } from "@/lib/data/admin";
import { describe } from "@/lib/audit-format";
import type { CurrentUser } from "@/lib/auth";
import { formatNumber, formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

type Tone = "info" | "warning" | "danger" | "success";
const TONE: Record<Tone, string> = { info: "text-info", warning: "text-warning", danger: "text-danger", success: "text-success" };
const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

/** الأرقام العلوية الخمسة (decision 53): each number is read through the user's session, so a manager sees his team only. */
export async function TopNumbers() {
  const supabase = await createClient();
  const head = { count: "exact", head: true } as const;
  const [pending, overdue, red, maint, closeAp, reqAp] = await Promise.all([
    count(supabase.from("tasks").select("id", head).eq("status", "open")),
    count(supabase.from("tasks").select("id", head).eq("status", "open").eq("level", "late")),
    count(supabase.from("incidents").select("id", head).neq("status", "closed")),
    count(supabase.from("maintenance_tickets").select("id", head).in("status", ["new", "assigned", "in_progress"])),
    count(supabase.from("close_approvals").select("id", head).eq("status", "pending")),
    count(supabase.from("material_requests").select("id", head).eq("status", "pending_approval")),
  ]);
  const cells: { label: string; value: number; tone: Tone }[] = [
    { label: "معلق", value: pending, tone: pending ? "warning" : "success" },
    { label: "متأخر", value: overdue, tone: overdue ? "danger" : "success" },
    { label: "تنبيهات حمراء", value: red, tone: red ? "danger" : "success" },
    { label: "صيانة مفتوحة", value: maint, tone: maint ? "info" : "success" },
    { label: "بانتظار الاعتماد", value: closeAp + reqAp, tone: closeAp + reqAp ? "warning" : "success" },
  ];
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5" data-testid="top-numbers">
      {cells.map((c) => (
        <div key={c.label} className="rounded-lg border bg-card p-3 text-center shadow-card">
          <div className={cn("text-3xl font-bold", TONE[c.tone])}>{formatNumber(c.value)}</div>
          <div className="text-base text-muted-foreground">{c.label}</div>
        </div>
      ))}
    </div>
  );
}

/** شريط الأحداث المباشر: the admin sees every change; others see their own latest notifications. */
export async function LiveFeed({ user }: { user: CurrentUser }) {
  let items: { id: string; text: string; at: string }[] = [];
  if (user.isAdmin) {
    const users = await listUsers();
    const [rows, names] = await Promise.all([getAudit({ hideSystem: true, limit: 12 }), getNames(users)]);
    items = rows.map((r) => ({ id: r.id, text: `${r.actor_id ? (names.users[r.actor_id] ?? "مستخدم") : "النظام"}: ${describe(r, names)}`, at: r.created_at }));
  } else {
    const supabase = await createClient();
    const { data } = await supabase.from("notifications").select("id, title, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(8);
    items = (data ?? []).map((n) => ({ id: n.id, text: n.title, at: n.created_at }));
  }
  if (!items.length) return null;
  return (
    <section aria-label="الأحداث المباشرة" className="mb-4 rounded-lg border bg-card p-3" data-testid="live-feed">
      <h2 className="mb-2 font-bold">آخر الأحداث</h2>
      <ul className="max-h-40 space-y-1 overflow-y-auto text-base">
        {items.map((i) => (
          <li key={i.id} className="flex justify-between gap-3">
            <span>{i.text}</span>
            <span className="shrink-0 text-sm text-muted-foreground" suppressHydrationWarning>{formatRelative(i.at)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const RANK: Record<string, number> = { green: 1, yellow: 2, red: 3 };
const WASTE_TONE: Record<string, { label: string; cls: string }> = {
  green: { label: "أخضر", cls: "bg-success/12 text-success" },
  yellow: { label: "أصفر", cls: "bg-warning/14 text-[color-mix(in_oklch,var(--warning),black_25%)] dark:text-warning" },
  red: { label: "أحمر", cls: "bg-danger/12 text-danger" },
};

/** المشاريع حسب لون الهدر: the worst colour among each project's open and closed requests (read as the user, so by RLS). */
export async function ProjectsByWaste() {
  const supabase = await createClient();
  const { data } = await supabase.from("material_requests").select("project_id, color, projects(name)").in("color", ["green", "yellow", "red"]).not("status", "in", "(rejected,cancelled)");
  const by = new Map<string, { name: string; worst: string; red: number; yellow: number; green: number }>();
  for (const r of (data ?? []) as unknown as { project_id: string; color: string; projects: { name: string } | null }[]) {
    const e = by.get(r.project_id) ?? { name: r.projects?.name ?? "مشروع", worst: "green", red: 0, yellow: 0, green: 0 };
    e[r.color as "red" | "yellow" | "green"]++;
    if (RANK[r.color] > RANK[e.worst]) e.worst = r.color;
    by.set(r.project_id, e);
  }
  const rows = [...by.values()].sort((a, b) => RANK[b.worst] - RANK[a.worst] || b.red - a.red);
  if (!rows.length) return null;
  return (
    <section aria-label="المشاريع حسب لون الهدر" className="mb-4 rounded-lg border bg-card p-3" data-testid="waste-by-project">
      <h2 className="mb-2 font-bold">المشاريع حسب لون الهدر</h2>
      <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center justify-between gap-2 rounded-md border p-2">
            <span className="font-medium">{r.name}</span>
            <span className="flex items-center gap-2 text-sm">
              <span className={cn("rounded-full px-2 py-0.5 font-bold", WASTE_TONE[r.worst].cls)}>{WASTE_TONE[r.worst].label}</span>
              <span className="text-muted-foreground">حمراء {formatNumber(r.red)} · صفراء {formatNumber(r.yellow)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
