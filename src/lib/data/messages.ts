import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Priority = "normal" | "important" | "urgent";
export type MyMessage = { id: string; title: string; body: string; priority: Priority; sender: string; createdAt: string; readAt: string | null };
export type SentMessage = { id: string; title: string; body: string; priority: Priority; audience: string; createdAt: string; total: number; read: number; unreadNames: string[] };

/** Messages addressed to the user: unread first, then the latest read ones. */
export async function myMessages(userId: string, limit = 10): Promise<MyMessage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("message_recipients")
    .select("read_at, admin_messages(id, title, body, priority, created_at, users:sender_id(full_name))")
    .eq("user_id", userId)
    .order("read_at", { ascending: false, nullsFirst: true })
    .limit(60);
  if (error) throw error;
  type R = { read_at: string | null; admin_messages: { id: string; title: string; body: string; priority: Priority; created_at: string; users: { full_name: string } | null } | null };
  return ((data ?? []) as unknown as R[])
    .filter((r) => r.admin_messages)
    .map((r) => ({ id: r.admin_messages!.id, title: r.admin_messages!.title, body: r.admin_messages!.body, priority: r.admin_messages!.priority, sender: r.admin_messages!.users?.full_name ?? "الإدارة", createdAt: r.admin_messages!.created_at, readAt: r.read_at }))
    .sort((a, b) => Number(!!a.readAt) - Number(!!b.readAt) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

/** What the admin sent, with read receipts. */
export async function sentMessages(): Promise<SentMessage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("admin_messages")
    .select("id, title, body, priority, audience, created_at, message_recipients(read_at, users:user_id(full_name))")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  type R = { id: string; title: string; body: string; priority: Priority; audience: string; created_at: string; message_recipients: { read_at: string | null; users: { full_name: string } | null }[] };
  return ((data ?? []) as unknown as R[]).map((m) => ({
    id: m.id,
    title: m.title,
    body: m.body,
    priority: m.priority,
    audience: m.audience,
    createdAt: m.created_at,
    total: m.message_recipients.length,
    read: m.message_recipients.filter((r) => r.read_at).length,
    unreadNames: m.message_recipients.filter((r) => !r.read_at).map((r) => r.users?.full_name ?? "—"),
  }));
}
