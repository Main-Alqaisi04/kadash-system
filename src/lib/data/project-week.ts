import "server-only";
import { getHolders } from "@/lib/data/stock";
import { createClient } from "@/lib/supabase/server";

export type WeekRow = { place: string; item: string; unit: string; inQty: number; outQty: number; missing: number };

/** One project's last 7 days from confirmed ledger movements, per place (floor / apartment / project) and item. RLS applies. */
export async function getProjectWeek(projectId: string, days = 7): Promise<WeekRow[]> {
  const supabase = await createClient();
  const holders = await getHolders();
  const mine = new Set([...holders.values()].filter((h) => h.projectId === projectId).map((h) => h.id));
  if (!mine.size) return [];
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const { data, error } = await supabase
    .from("transfer_lines")
    .select("qty, qty_received, items(name, units(name)), transfers!inner(status, from_holder, to_holder, created_at)")
    .gte("created_at", since)
    .in("transfers.status", ["confirmed", "partial", "closed"])
    .or(`from_holder.in.(${[...mine].join(",")}),to_holder.in.(${[...mine].join(",")})`, { referencedTable: "transfers" })
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) throw error;
  type R = { qty: number | string; qty_received: number | string | null; items: { name: string; units: { name: string } | null } | null; transfers: { from_holder: string | null; to_holder: string | null } };
  const out = new Map<string, WeekRow>();
  const row = (holder: string, r: R) => {
    const place = holders.get(holder)?.name ?? "—";
    const key = `${place}|${r.items?.name}`;
    if (!out.has(key)) out.set(key, { place, item: r.items?.name ?? "—", unit: r.items?.units?.name ?? "", inQty: 0, outQty: 0, missing: 0 });
    return out.get(key)!;
  };
  for (const r of (data ?? []) as unknown as R[]) {
    const sent = Number(r.qty);
    const got = Number(r.qty_received ?? r.qty);
    const { from_holder: f, to_holder: t } = r.transfers;
    if (t && mine.has(t)) { const w = row(t, r); w.inQty += got; w.missing += Math.max(0, sent - got); }
    if (f && mine.has(f)) row(f, r).outQty += sent;
  }
  return [...out.values()].sort((a, b) => a.place.localeCompare(b.place, "ar", { numeric: true }) || a.item.localeCompare(b.item, "ar"));
}
