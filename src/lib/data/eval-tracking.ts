import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type TrackedCycle = {
  id: string; name: string; label: string; endsOn: string; total: number; late: boolean;
  /** how many people are past each stage: self_1, manager_1, self_2, done */
  passed: [number, number, number, number];
  waiting: { id: string; name: string; status: string }[];
};
const RANK: Record<string, number> = { self_1: 0, manager_1: 1, self_2: 2, manager_2: 3, done: 4 };

/** Every open cycle (not only the first) with per-stage counts and who is still pending. One query, through the user's session. */
export const getTrackedCycles = cache(async (): Promise<TrackedCycle[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("evaluation_cycles")
    .select("id, name, short_name, ends_on, evaluations(id, status, users!evaluations_employee_id_fkey(full_name))")
    .eq("status", "open")
    .is("hidden_at", null)
    .order("sent_at", { ascending: false })
    .limit(12);
  type Db = { id: string; name: string; short_name: string | null; ends_on: string; evaluations: { id: string; status: string; users: { full_name: string } | null }[] };
  const today = new Date().toISOString().slice(0, 10);
  return ((data ?? []) as unknown as Db[]).map((c, i) => ({
    id: c.id, name: c.name, label: c.short_name?.trim() || String(i + 1), endsOn: c.ends_on, total: c.evaluations.length, late: c.ends_on < today,
    passed: [0, 1, 2, 4].map((r) => c.evaluations.filter((e) => RANK[e.status] > (r === 4 ? 3 : r)).length) as TrackedCycle["passed"],
    waiting: c.evaluations.filter((e) => e.status !== "done").map((e) => ({ id: e.id, name: e.users?.full_name ?? "—", status: e.status })),
  }));
});
