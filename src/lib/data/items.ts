import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ItemClass } from "./stock";


export type UnitFull = { id: string; name: string; aliases: string[]; allow_decimal: boolean; active: boolean; sort: number; used: number };

export type ItemRow = {
  id: string;
  code: string;
  name: string;
  normalizedName: string;
  itemClass: ItemClass;
  category: string | null;
  shape: string | null;
  size: string | null;
  unitId: string;
  unitName: string;
  estPrice: number | null;
  source: string;
  active: boolean;
  notes: string | null;
  createdAt: string;
  conversions: { id: string; unitId: string; unitName: string; factor: number }[];
  /** total balance across every holder the user may see */
  balance: number;
};

export async function listUnits(): Promise<UnitFull[]> {
  const supabase = await createClient();
  const [{ data, error }, { data: used }] = await Promise.all([
    supabase.from("units").select("id, name, aliases, allow_decimal, active, sort").order("sort").order("name"),
    supabase.from("items").select("unit_id"),
  ]);
  if (error) throw error;
  const count = new Map<string, number>();
  for (const r of used ?? []) count.set(r.unit_id, (count.get(r.unit_id) ?? 0) + 1);
  return (data ?? []).map((u) => ({ ...u, used: count.get(u.id) ?? 0 })) as UnitFull[];
}

export async function listItems(): Promise<ItemRow[]> {
  const supabase = await createClient();
  const [{ data, error }, { data: stock, error: e2 }] = await Promise.all([
    supabase
      .from("items")
      .select(
        "id, code, name, normalized_name, item_class, category, shape, size, unit_id, est_price, source, active, notes, created_at, units(name), unit_conversions(id, unit_id, factor, units(name))",
      )
      .order("name"),
    supabase.from("v_stock").select("item_id, qty"),
  ]);
  if (error) throw error;
  if (e2) throw e2;
  const bal = new Map<string, number>();
  for (const s of stock ?? []) bal.set(s.item_id, (bal.get(s.item_id) ?? 0) + Number(s.qty));
  type Row = {
    id: string;
    code: string;
    name: string;
    normalized_name: string;
    item_class: ItemClass;
    category: string | null;
    shape: string | null;
    size: string | null;
    unit_id: string;
    est_price: number | null;
    source: string;
    active: boolean;
    notes: string | null;
    created_at: string;
    units: { name: string } | null;
    unit_conversions: { id: string; unit_id: string; factor: number; units: { name: string } | null }[];
  };
  return ((data ?? []) as unknown as Row[]).map((i) => ({
    id: i.id,
    code: i.code,
    name: i.name,
    normalizedName: i.normalized_name,
    itemClass: i.item_class,
    category: i.category,
    shape: i.shape,
    size: i.size,
    unitId: i.unit_id,
    unitName: i.units?.name ?? "",
    estPrice: i.est_price === null ? null : Number(i.est_price),
    source: i.source,
    active: i.active,
    notes: i.notes,
    createdAt: i.created_at,
    conversions: i.unit_conversions.map((c) => ({ id: c.id, unitId: c.unit_id, unitName: c.units?.name ?? "", factor: Number(c.factor) })),
    balance: Math.round((bal.get(i.id) ?? 0) * 1000) / 1000,
  }));
}
