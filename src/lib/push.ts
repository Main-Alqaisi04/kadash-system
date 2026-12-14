import "server-only";
import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Send the pending urgent pushes (or one by id). Each row is claimed first (pushed_at), so a push goes out once.
 * Returns how many notifications were claimed. Without VAPID keys nothing is sent and nothing is claimed.
 */
export async function sendPendingPushes(id?: string | null): Promise<number> {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return 0;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@ops.internal", pub, priv);

  const db = createAdminClient();
  let q = db
    .from("notifications")
    .update({ pushed_at: new Date().toISOString() })
    .is("pushed_at", null)
    .lte("push_due_at", new Date().toISOString());
  if (id) q = q.eq("id", id);
  const { data: claimed } = await q.select("id, user_id, title, body, link");
  for (const n of claimed ?? []) {
    const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", n.user_id);
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: n.title, body: n.body, link: n.link }),
        );
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
      }
    }
  }
  return claimed?.length ?? 0;
}
