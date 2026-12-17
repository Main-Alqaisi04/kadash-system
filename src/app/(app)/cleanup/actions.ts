"use server";

import { beforeOf } from "@/lib/cleanup";
import { adminAction, check, ActionError, type ActionResult } from "@/lib/actions";

export type CleanupParams = { cat: string; days: number; project: string; cycle: string; hidden: boolean };
const CATS = ["notifications", "audit", "shortages", "evaluations", "ratings", "maintenance"];
const uuid = (v: string) => (/^[0-9a-f-]{36}$/i.test(v) ? v : null);
const args = (p: CleanupParams) => ({ p_cat: p.cat, p_before: beforeOf(Math.max(0, Math.floor(p.days))), p_project: uuid(p.project), p_cycle: uuid(p.cycle), p_hidden: !!p.hidden });

export async function cleanupPreviewAction(p: CleanupParams): Promise<ActionResult<{ count: number; evaluations?: number }>> {
  return adminAction(async ({ supabase }) => {
    if (!CATS.includes(p.cat)) throw new ActionError("قسم غير معروف.");
    return check(await supabase.rpc("cleanup_preview", args(p))).data as { count: number; evaluations?: number };
  });
}

export async function cleanupRunAction(p: CleanupParams, mode: "archive" | "restore" | "delete"): Promise<ActionResult<{ affected: number; left: number }>> {
  return adminAction(async ({ supabase }) => {
    if (!CATS.includes(p.cat)) throw new ActionError("قسم غير معروف.");
    return check(await supabase.rpc("cleanup_run", { ...args(p), p_mode: mode })).data as { affected: number; left: number };
  });
}

export async function demoPreviewAction(): Promise<ActionResult<Record<string, number>>> {
  return adminAction(async ({ supabase }) => check(await supabase.rpc("cleanup_preview", { p_cat: "demo", p_before: new Date().toISOString() })).data as Record<string, number>);
}

/** Runs the wipe inside a sub-transaction that is always rolled back: tells whether the real wipe would succeed. Deletes nothing. */
export async function demoCheckAction(): Promise<ActionResult<{ ok: boolean; error?: string }>> {
  return adminAction(async ({ supabase }) => check(await supabase.rpc("cleanup_demo_check")).data as { ok: boolean; error?: string });
}

export async function demoRunAction(): Promise<ActionResult<Record<string, number>>> {
  return adminAction(async ({ supabase }) => check(await supabase.rpc("cleanup_demo")).data as Record<string, number>);
}

export async function saveRetentionAction(notificationsDays: number, auditDays: number): Promise<ActionResult> {
  const n = Math.floor(notificationsDays);
  const a = Math.floor(auditDays);
  if (!(n >= 7 && n <= 3650 && a >= 30 && a <= 3650)) return { ok: false, error: "الإشعارات من 7 أيام فأكثر، وسجل النشاط من 30 يوماً فأكثر." };
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("settings").update({ value: { notifications_days: n, audit_days: a } }).eq("key", "retention"));
  });
}
