"use server";

import { adminAction, check, type ActionResult } from "@/lib/actions";

export async function revertAuditAction(auditId: string, reason: string): Promise<ActionResult> {
  if (!reason?.trim()) return { ok: false, error: "اكتب سبب التراجع" };
  return adminAction(async ({ supabase }) => {
    check(await supabase.rpc("revert_audit", { p_audit: auditId, p_reason: reason.trim() }));
  });
}
