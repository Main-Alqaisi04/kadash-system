import type { Metadata } from "next";
import { Bell } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MarkRead } from "./mark-read";
import { NotificationList } from "./notification-list";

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
  const unread = (data ?? []).filter((n) => !n.read_at).length;
  return (
    <>
      <PageHeader title="الإشعارات" description="التنبيهات العاجلة (تلف، فقدان، نقص، رفض، تأخير) والتسليمات التي وصلتك. التنبيه العاجل يصل جوالك حتى في ساعات الهدوء، والعادي يبقى هنا فقط." />
      {!data?.length ? (
        <EmptyState icon={Bell} title="لا توجد إشعارات" />
      ) : (
        <div className="mx-auto max-w-2xl space-y-3">
          {unread > 0 && <MarkRead />}
          <NotificationList rows={data} canResend={canResend} options={options} />
        </div>
      )}
    </>
  );
}
