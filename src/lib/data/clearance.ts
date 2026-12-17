import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ClearanceHolding = { holderId: string; projectId: string | null; project: string | null; itemId: string; item: string; unit: string; condition: "new" | "used" | "damaged" | "lost"; qty: number };
export type Clearance = {
  holdings: ClearanceHolding[];
  pending: { id: string; docNo: string; type: string; from: string | null; to: string | null }[];
  keeperOf: string[];
  managerOf: string[];
};

/** What a person holds and what blocks his clearance (براءة ذمة). Admin / custody.edit only (the function checks). */
export async function getClearance(userId: string): Promise<Clearance> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("person_clearance", { p_user: userId });
  if (error) throw error;
  const d = (data ?? {}) as Record<string, unknown>;
  const rows = (d.holdings ?? []) as Record<string, unknown>[];
  return {
    holdings: rows.map((r) => ({
      holderId: String(r.holder_id), projectId: (r.project_id as string | null) ?? null, project: (r.project as string | null) ?? null,
      itemId: String(r.item_id), item: String(r.item), unit: String(r.unit), condition: r.condition as ClearanceHolding["condition"], qty: Number(r.qty),
    })),
    pending: ((d.pending ?? []) as Record<string, unknown>[]).map((r) => ({ id: String(r.id), docNo: String(r.doc_no), type: String(r.type), from: (r.from as string | null) ?? null, to: (r.to as string | null) ?? null })),
    keeperOf: (d.keeper_of ?? []) as string[],
    managerOf: (d.manager_of ?? []) as string[],
  };
}
