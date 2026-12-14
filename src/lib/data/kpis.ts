import "server-only";
import { listRequests } from "@/lib/data/waste";
import { createClient } from "@/lib/supabase/server";

const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
const head = { count: "exact", head: true } as const;

export type Kpis = { pending: number; critical: number; maintenance: number; approvals: number; satisfiedPct: number | null; feedbackCount: number };

/** The five top numbers of the dashboard, read through the user's session (a manager sees his team only). */
export async function getKpis(): Promise<Kpis> {
  const supabase = await createClient();
  const [pending, incidents, maintenance, closeAp, reqAp, { data: fb }, reqs] = await Promise.all([
    count(supabase.from("tasks").select("id", head).eq("status", "open")),
    count(supabase.from("incidents").select("id", head).neq("status", "closed")),
    count(supabase.from("maintenance_tickets").select("id", head).in("status", ["assigned", "in_progress"])),
    count(supabase.from("close_approvals").select("id", head).eq("status", "pending")),
    count(supabase.from("material_requests").select("id", head).eq("status", "pending_approval")),
    supabase.from("customer_feedback").select("satisfied").order("created_at", { ascending: false }).limit(100),
    listRequests(),
  ]);
  const total = fb?.length ?? 0;
  return {
    pending,
    critical: incidents + reqs.filter((r) => r.color === "red" && !["rejected", "cancelled"].includes(r.status)).length,
    maintenance,
    approvals: closeAp + reqAp,
    satisfiedPct: total ? Math.round((fb!.filter((f) => f.satisfied).length / total) * 100) : null,
    feedbackCount: total,
  };
}
