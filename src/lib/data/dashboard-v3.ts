import "server-only";
import { createClient } from "@/lib/supabase/server";

export type DashNumbers = { shortages: number; transit: number; urgentMaintenance: number; newRequests: number; awaitingApproval: number; closeApprovals: number };

const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

/** V3 R1-G: the numbers behind the admin's first screen. RLS decides what the user may count. */
export async function getDashNumbers(): Promise<DashNumbers> {
  const s = await createClient();
  const head = { count: "exact" as const, head: true };
  const [shortages, transit, urgentMaintenance, newRequests, awaitingApproval, closeApprovals] = await Promise.all([
    count(s.from("incidents").select("id", head).eq("kind", "shortage").neq("status", "closed")),
    count(s.from("transfers").select("id", head).eq("status", "pending")),
    count(s.from("maintenance_tickets").select("id", head).eq("priority", "urgent").in("status", ["new", "assigned", "in_progress"])),
    count(s.from("material_requests").select("id", head).eq("status", "approved")),
    count(s.from("material_requests").select("id", head).eq("status", "pending_approval")),
    count(s.from("close_approvals").select("id", head).eq("status", "pending")),
  ]);
  return { shortages, transit, urgentMaintenance, newRequests, awaitingApproval, closeApprovals };
}
