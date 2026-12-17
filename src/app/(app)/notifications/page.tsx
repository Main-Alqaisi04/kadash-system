import type { Metadata } from "next";
import { Bell } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MarkRead } from "./mark-read";
import { NotificationList } from "./notification-list";
import type { InlineAct } from "./inline-actions";

export const metadata: Metadata = { title: "الإشعارات" };

export default async function NotificationsPage() {
  const user = await requireScreen("tasks.notifications");
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, severity, category, title, body, link, read_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const canResend = user.isAdmin || user.permissions.has("tasks.edit");
  const options = canResend
    ? (((await supabase.rpc("directory")).data ?? []) as { id: string; full_name: string }[]).map((p) => ({ id: p.id, label: p.full_name }))
    : [];
  // one query: my open receive / approval tasks, matched to the notification links (/transfers/<id>, /requests/<id>)
  const { data: open } = await supabase.from("tasks").select("type, ref_table, ref_id").eq("assignee_id", user.id).eq("status", "open").in("type", ["receive", "approval"]);
  const acts: Record<string, InlineAct> = {};
  for (const n of data ?? []) {
    const m = n.link?.match(/^\/(transfers|requests)\/([0-9a-f-]{36})$/i);
    if (!m) continue;
    const hit = (open ?? []).find((t) => t.ref_id === m[2] && ((m[1] === "transfers" && t.type === "receive") || (m[1] === "requests" && t.type === "approval" && t.ref_table === "material_requests")));
    if (hit) acts[n.id] = { kind: hit.type === "receive" ? "receive" : "approve", id: m[2] };
  }
  const unread = (data ?? []).filter((n) => !n.read_at).length;
  return (
    <>
      <PageHeader title="الإشعارات" description="التنبيهات العاجلة (تلف، فقدان، نقص، رفض، تأخير) والتسليمات التي وصلتك. التنبيه العاجل يصل جوالك حتى في ساعات الهدوء، والعادي يبقى هنا فقط." />
      {!data?.length ? (
        <EmptyState icon={Bell} title="لا توجد إشعارات" />
      ) : (
        <div className="mx-auto max-w-2xl space-y-3">
          {unread > 0 && <MarkRead />}
          <NotificationList rows={data} acts={acts} canResend={canResend} options={options} />
        </div>
      )}
    </>
  );
}
