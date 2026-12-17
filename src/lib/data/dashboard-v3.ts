import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type DashNumbers = {
  shortages: number; transit: number; urgentMaintenance: number; runningMaintenance: number; newRequests: number; awaitingApproval: number; closeApprovals: number;
  newRatings: number; maintRequests: number; lateMaintenance: number; newItems: number; newUsers: number; pendingRegs: number; designNew: number; todayTransfers: number; lowStock: number; openReports: number;
};

/** Every dashboard counter in ONE database call (dash_counts); RLS decides what the user may count. */
export const getDashNumbers = cache(async (): Promise<DashNumbers> => {
  const s = await createClient();
  const { data } = await s.rpc("dash_counts");
  const d = (data ?? {}) as Record<string, number>;
  const n = (k: string) => Number(d[k] ?? 0);
  return {
    shortages: n("shortages"), transit: n("transit"), urgentMaintenance: n("urgent_maint"), runningMaintenance: n("running_maint"), newRequests: n("new_requests"), awaitingApproval: n("awaiting"), closeApprovals: n("close_approvals"),
    newRatings: n("new_ratings"), maintRequests: n("maint_requests"), lateMaintenance: n("late_maint"), newItems: n("new_items"), newUsers: n("new_users"), pendingRegs: n("pending_regs"), designNew: n("design_new"), todayTransfers: n("today_transfers"),
    lowStock: n("low_stock"), openReports: n("open_reports"),
  };
});

export type LowStockRow = { itemId: string; name: string; unit: string; qty: number; min: number };
export async function getLowStock(): Promise<LowStockRow[]> {
  const s = await createClient();
  const { data } = await s.rpc("low_stock");
  return ((data ?? []) as { item_id: string; item: string; unit: string; qty: number; min_qty: number }[]).map((r) => ({ itemId: r.item_id, name: r.item, unit: r.unit, qty: Number(r.qty), min: Number(r.min_qty) }));
}
