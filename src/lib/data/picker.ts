import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Condition } from "@/lib/import/normalize";

export type Kit = { id: string; name: string; lines: { itemId: string; qty: number; condition: Condition }[] };
export type PickerExtras = { kits: Kit[]; recent: string[]; recipients: string[] };

/** Ready kits (قوائم جاهزة) and my recent items for the item picker: two small requests, run in parallel. */
export async function getPickerExtras(): Promise<PickerExtras> {
  const supabase = await createClient();
  const [{ data: kits }, { data: recent }, { data: recipients }] = await Promise.all([
    supabase.from("item_kits").select("id, name, item_kit_lines(item_id, qty, condition, sort_order)").eq("active", true).order("name"),
    supabase.rpc("recent_items", { p_limit: 12 }),
    supabase.rpc("recent_recipients", { p_limit: 3 }),
  ]);
  return {
    kits: ((kits ?? []) as unknown as { id: string; name: string; item_kit_lines: { item_id: string; qty: number; condition: Condition; sort_order: number }[] }[]).map((k) => ({
      id: k.id,
      name: k.name,
      lines: [...k.item_kit_lines].sort((a, b) => a.sort_order - b.sort_order).map((l) => ({ itemId: l.item_id, qty: Number(l.qty), condition: l.condition })),
    })),
    recent: ((recent ?? []) as unknown as string[]) ?? [],
    recipients: ((recipients ?? []) as unknown as string[]) ?? [],
  };
}

export type LastOperation = {
  docNo: string;
  toKind: "user" | "party" | "apartment" | "floor" | "warehouse";
  toRef: string;
  toProject: string | null;
  lines: { itemId: string; qty: number; condition: Condition }[];
} | null;

/** "كرّر آخر عملية": the last delivery I made. */
export async function getLastOperation(): Promise<LastOperation> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("last_operation");
  const d = data as { doc_no: string; to_kind: LastOperation extends null ? never : string; to_ref: string; to_project: string | null; lines: { item_id: string; qty: number; condition: Condition }[] } | null;
  if (!d) return null;
  return {
    docNo: d.doc_no,
    toKind: d.to_kind as NonNullable<LastOperation>["toKind"],
    toRef: d.to_ref,
    toProject: d.to_project,
    lines: (d.lines ?? []).map((l) => ({ itemId: l.item_id, qty: Number(l.qty), condition: l.condition })),
  };
}

/**
 * V3 R1-B: the delivery screen lists EVERY active item (not only what the warehouse holds). `balances` carries what this
 * holder has per condition; an item with nothing shows greyed with a warning instead of disappearing.
 */
export async function getIssueCatalog(holderId: string | null): Promise<import("@/components/custody/line-picker").PickOption[]> {
  const supabase = await createClient();
  // PostgREST returns at most 1000 rows per request: read the catalogue in pages so no item silently disappears
  const items: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("items").select("id, name, item_class, units(name, allow_decimal), item_groups(name)").eq("active", true).order("name").range(from, from + 999);
    items.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const stock: unknown[] = [];
  for (let from = 0; holderId; from += 1000) {
    const { data } = await supabase.from("v_stock").select("item_id, condition, qty").eq("holder_id", holderId).range(from, from + 999);
    stock.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const bal = new Map<string, Partial<Record<Condition, number>>>();
  for (const s of (stock ?? []) as { item_id: string; condition: Condition; qty: number | string }[]) {
    const m = bal.get(s.item_id) ?? {};
    m[s.condition] = (m[s.condition] ?? 0) + Number(s.qty);
    bal.set(s.item_id, m);
  }
  type Row = { id: string; name: string; item_class: "consumable" | "tool"; units: { name: string; allow_decimal: boolean } | null; item_groups: { name: string } | null };
  return ((items ?? []) as unknown as Row[]).map((i) => ({
    itemId: i.id,
    name: i.name,
    unit: i.units?.name ?? "",
    decimal: !!i.units?.allow_decimal,
    group: i.item_groups?.name ?? undefined,
    itemClass: i.item_class,
    balances: bal.get(i.id) ?? {},
  }));
}

/** Every active employee, recent first (keepers and admin only); `items` = how many items they hold now (0 allowed): the list for "استلام بضاعة" from a person. */
export async function getPeopleWithCustody(): Promise<{ id: string; name: string; role: string; items: number }[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("people_with_custody");
  return ((data ?? []) as { user_id: string; full_name: string; role_name: string | null; items: number }[]).map((p) => ({ id: p.user_id, name: p.full_name, role: p.role_name ?? "موظفون", items: p.items }));
}
