import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { requireScreen } from "@/lib/auth";
import { formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { MarkRead } from "./mark-read";

export const metadata: Metadata = { title: "الإشعارات" };

export default async function NotificationsPage() {
  const user = await requireScreen("tasks.notifications");
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, severity, title, body, link, read_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const unread = (data ?? []).filter((n) => !n.read_at).length;
  return (
    <>
      <PageHeader title="الإشعارات" description="التنبيهات العاجلة (نقص، رفض استلام) والتسليمات التي وصلتك." />
      {!data?.length ? (
        <EmptyState icon={Bell} title="لا توجد إشعارات" />
      ) : (
        <div className="mx-auto max-w-2xl space-y-3">
          {unread > 0 && <MarkRead />}
          <ul className="space-y-2">
            {data.map((n) => (
              <li key={n.id} className={`rounded-lg border bg-card p-3 ${n.read_at ? "opacity-70" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge tone={n.severity === "urgent" ? "danger" : "info"}>{n.severity === "urgent" ? "عاجل" : "جديد"}</StatusBadge>
                  <span className="text-sm text-muted-foreground" suppressHydrationWarning>{formatRelative(n.created_at)}</span>
                </div>
                <p className="mt-2 font-bold">{n.title}</p>
                {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
                {n.link && <Link href={n.link} className="mt-1 inline-block text-primary underline">فتح</Link>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
