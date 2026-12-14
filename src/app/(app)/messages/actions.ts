"use server";

import { ActionError, adminAction, check, userAction, type ActionResult } from "@/lib/actions";

export type MessageInput = { title: string; body: string; priority: "normal" | "important" | "urgent"; mode: "all" | "roles" | "users"; roles: string[]; users: string[] };

/** الرسائل: the admin writes to one person, several, a whole role, or everyone. */
export async function sendMessageAction(input: MessageInput): Promise<ActionResult<{ count: number }>> {
  return adminAction(async ({ supabase }) => {
    if (!input.title.trim() || !input.body.trim()) throw new ActionError("اكتب العنوان ونص الرسالة.");
    if (input.mode === "roles" && !input.roles.length) throw new ActionError("اختر دوراً واحداً على الأقل.");
    if (input.mode === "users" && !input.users.length) throw new ActionError("اختر شخصاً واحداً على الأقل.");
    const res = check(
      await supabase.rpc("send_admin_message", {
        p_title: input.title,
        p_body: input.body,
        p_priority: input.priority,
        p_users: input.mode === "users" ? input.users : [],
        p_roles: input.mode === "roles" ? input.roles : [],
        p_all: input.mode === "all",
      }),
    );
    return { count: Number((res.data as { count: number }).count) };
  });
}

export async function markMessageReadAction(id: string): Promise<ActionResult> {
  return userAction(() => true, async ({ supabase }) => {
    check(await supabase.rpc("mark_message_read", { p_id: id }));
  });
}
