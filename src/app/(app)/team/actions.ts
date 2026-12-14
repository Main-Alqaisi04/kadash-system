"use server";

import { ActionError, check, userAction, type ActionResult } from "@/lib/actions";

const UUID = /^[0-9a-f-]{36}$/i;
const text = (v: unknown) => String(v ?? "").trim();

export async function decideCloseAction(id: string, ok: boolean, note: string): Promise<ActionResult> {
  return userAction(() => true, async ({ supabase }) => {
    if (!ok && !text(note)) throw new ActionError("اكتب سبب الرفض.");
    check(await supabase.rpc("decide_close", { p_id: id, p_ok: ok, p_note: text(note) || null }));
  });
}

export type BulkItem = { kind: "close" | "request"; id: string };

/** اعتماد جماعي: every item goes through its normal function, so each is checked and audited on its own. */
export async function bulkApproveAction(items: BulkItem[]): Promise<ActionResult<{ done: number; failed: number }>> {
  return userAction(() => true, async ({ supabase }) => {
    let done = 0, failed = 0;
    for (const it of items.slice(0, 100)) {
      if (!UUID.test(it.id)) { failed++; continue; }
      const res = it.kind === "close"
        ? await supabase.rpc("decide_close", { p_id: it.id, p_ok: true, p_note: null })
        : await supabase.rpc("decide_request", { p_id: it.id, p_approve: true, p_note: null });
      if (res.error) failed++; else done++;
    }
    if (!done && failed) throw new ActionError("تعذّر اعتماد العناصر المحددة. افتح كل عنصر وراجعه.");
    return { done, failed };
  });
}

export async function resendTaskAction(taskId: string, userId: string | null): Promise<ActionResult> {
  return userAction((u) => u.permissions.has("tasks.edit"), async ({ supabase }) => {
    check(await supabase.rpc("resend_task", { p_id: taskId, p_user: userId || null }));
  });
}

export async function resendNotificationAction(id: string, userId: string | null): Promise<ActionResult> {
  return userAction((u) => u.permissions.has("tasks.edit"), async ({ supabase }) => {
    check(await supabase.rpc("resend_notification", { p_id: id, p_user: userId || null }));
  });
}
