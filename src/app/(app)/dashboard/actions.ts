"use server";

import { adminAction, userAction, type ActionResult } from "@/lib/actions";
import type { DashboardLayout } from "@/lib/auth";

const clean = (l: DashboardLayout): DashboardLayout => {
  const list = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length < 60))].slice(0, 80) : []);
  return { order: list(l?.order), hidden: list(l?.hidden), collapsed: list(l?.collapsed), bottom: list(l?.bottom), tiles: list(l?.tiles) };
};

/** The user's own dashboard layout (show/hide, order, collapsed, moved to the bottom). Empty = follow the role default. */
export async function saveMyDashboardAction(layout: DashboardLayout | null): Promise<ActionResult> {
  return userAction(() => true, async ({ supabase, user }) => {
    const dashboard = layout ? clean(layout) : {};
    const { error } = await supabase.from("user_prefs").upsert({ user_id: user.id, dashboard, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
  });
}

/** The admin sets the default layout for a role (or "*" for every role without its own). */
export async function saveDashboardDefaultAction(roleKey: string, layout: DashboardLayout): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const { data } = await supabase.from("settings").select("value").eq("key", "dashboard_defaults").maybeSingle();
    const value = { ...((data?.value as Record<string, DashboardLayout>) ?? {}), [roleKey]: clean(layout) };
    const { error } = await supabase.from("settings").update({ value }).eq("key", "dashboard_defaults");
    if (error) throw error;
  });
}
