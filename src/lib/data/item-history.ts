import "server-only";
import { getHolders } from "@/lib/data/stock";
import { createClient } from "@/lib/supabase/server";

export type HistoryEvent = { id: string; at: string; type: string; docNo: string; status: string; from: string; to: string; qty: number; unit: string; condition: string; note: string | null; transferId: string };
export type HistoryFilter = { person?: string; project?: string; from?: string; to?: string };

/** The whole story of one item from the ledger: every movement (deliveries, returns, corrections, shortages come as short receipts). RLS applies. */
export async function getItemHistory(itemId: string, f: HistoryFilter = {}, limit = 300): Promise<HistoryEvent[]> {
  const supabase = await createClient();
  const holders = await getHolders();
  let q = supabase
    .from("transfer_lines")
    .select("id, qty, qty_received, condition, transfers!inner(id, doc_no, type, status, from_holder, to_holder, created_at, reason, notes), items(units(name))")
    .eq("item_id", itemId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (/^\d{4}-\d{2}-\d{2}$/.test(f.from ?? "")) q = q.gte("created_at", `${f.from}T00:00:00+03:00`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(f.to ?? "")) q = q.lte("created_at", `${f.to}T23:59:59.999+03:00`);
  const { data, error } = await q;
  if (error) throw error;
  type Row = { id: string; qty: number | string; qty_received: number | string | null; condition: string; transfers: { id: string; doc_no: string; type: string; status: string; from_holder: string | null; to_holder: string | null; created_at: string; reason: string | null; notes: string | null }; items: { units: { name: string } | null } | null };
  const name = (id: string | null) => (id ? (holders.get(id)?.name ?? "—") : "—");
  let rows = ((data ?? []) as unknown as Row[]).map((r) => ({
    ev: {
      id: r.id, at: r.transfers.created_at, type: r.transfers.type, docNo: r.transfers.doc_no, status: r.transfers.status, from: name(r.transfers.from_holder), to: name(r.transfers.to_holder),
      qty: Number(r.qty_received ?? r.qty), unit: r.items?.units?.name ?? "", condition: r.condition, note: r.transfers.reason ?? r.transfers.notes, transferId: r.transfers.id,
    } satisfies HistoryEvent,
    fh: r.transfers.from_holder, th: r.transfers.to_holder,
  }));
  if (f.person) {
    const ids = new Set([...holders.values()].filter((h) => h.userId === f.person || h.partyId === f.person).map((h) => h.id));
    rows = rows.filter((r) => (r.fh && ids.has(r.fh)) || (r.th && ids.has(r.th)));
  }
  if (f.project) {
    const ids = new Set([...holders.values()].filter((h) => h.projectId === f.project).map((h) => h.id));
    rows = rows.filter((r) => (r.fh && ids.has(r.fh)) || (r.th && ids.has(r.th)));
  }
  return rows.map((r) => r.ev);
}
