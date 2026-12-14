import type { Metadata } from "next";
import { UsersRound } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/common/states";
import { StatusBadge, type StatusTone } from "@/components/common/status-badge";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { getTeamIds } from "@/lib/data/admin";
import { formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ApprovalsBox, type PendingItem } from "./approvals-box";
import { ResendTask } from "./resend";

export const metadata: Metadata = { title: "فريقي" };
const LEVEL: Record<string, { tone: StatusTone; label: string }> = { late: { tone: "danger", label: "متأخر" }, warn: { tone: "warning", label: "معلق" }, ok: { tone: "info", label: "جديد" } };

export default async function TeamPage() {
  const user = await requireScreen("tasks.team");
  const supabase = await createClient();
  const [teamIds, dir, mine] = await Promise.all([
    getTeamIds(user.id),
    supabase.rpc("directory"),
    supabase.from("tasks").select("id, title, ref_table, ref_id, created_at").eq("type", "approval").eq("status", "open").eq("assignee_id", user.id).order("created_at"),
  ]);
  const people = (dir.data ?? []) as { id: string; full_name: string; role_name: string }[];
  const name = new Map(people.map((p) => [p.id, p]));
  const scope = user.isAdmin ? people.filter((p) => p.id !== user.id).map((p) => p.id) : teamIds;
  const { data: open } = scope.length
    ? await supabase.from("tasks").select("id, assignee_id, title, level, created_at, type").eq("status", "open").in("assignee_id", scope).neq("type", "approval").order("created_at")
    : { data: [] };

  const pending: PendingItem[] = (mine.data ?? [])
    .filter((t) => t.ref_id && (t.ref_table === "close_approvals" || t.ref_table === "material_requests"))
    .map((t) => ({ taskId: t.id, id: t.ref_id as string, kind: t.ref_table === "close_approvals" ? "close" : "request", title: t.title, at: t.created_at }));

  const byPerson = new Map<string, NonNullable<typeof open>>();
  for (const t of open ?? []) byPerson.set(t.assignee_id, [...(byPerson.get(t.assignee_id) ?? []), t]);
  const options = people.filter((p) => p.id !== user.id).map((p) => ({ id: p.id, label: p.full_name }));

  return (
    <>
      <PageHeader title="فريقي" description="موظفوك ومهامهم المعلقة، وما ينتظر اعتمادك." />
      <div className="mb-3"><LiveRefresh tables={["tasks", "close_approvals"]} /></div>
      <ApprovalsBox items={pending} />
      <h2 className="mb-2 mt-6 text-lg font-bold">مهام الفريق المعلقة</h2>
      {!byPerson.size ? (
        <EmptyState icon={UsersRound} title="لا توجد مهام معلقة عند فريقك" />
      ) : (
        <div className="space-y-4">
          {[...byPerson.entries()].map(([uid, tasks]) => (
            <section key={uid} className="rounded-lg border bg-card p-3">
              <h3 className="font-bold">{name.get(uid)?.full_name ?? "مستخدم"} <span className="text-sm font-normal text-muted-foreground">{name.get(uid)?.role_name}</span></h3>
              <ul className="mt-2 divide-y">
                {tasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={(LEVEL[t.level] ?? LEVEL.ok).tone}>{(LEVEL[t.level] ?? LEVEL.ok).label}</StatusBadge>
                      <span>{t.title}</span>
                      <span className="text-sm text-muted-foreground" suppressHydrationWarning>{formatRelative(t.created_at)}</span>
                    </div>
                    {(user.isAdmin || user.permissions.has("tasks.edit")) && <ResendTask taskId={t.id} options={options} />}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
