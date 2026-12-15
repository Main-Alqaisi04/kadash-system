import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Condition } from "@/lib/import/normalize";

export type Kit = { id: string; name: string; lines: { itemId: string; qty: number; condition: Condition }[] };
export type PickerExtras = { kits: Kit[]; recent: string[] };

/** Ready kits (قوائم جاهزة) and my recent items for the item picker: two small requests, run in parallel. */
export async function getPickerExtras(): Promise<PickerExtras> {
  const supabase = await createClient();
  const [{ data: kits }, { data: recent }] = await Promise.all([
    supabase.from("item_kits").select("id, name, item_kit_lines(item_id, qty, condition, sort_order)").eq("active", true).order("name"),
    supabase.rpc("recent_items", { p_limit: 12 }),
  ]);
  return {
    kits: ((kits ?? []) as unknown as { id: string; name: string; item_kit_lines: { item_id: string; qty: number; condition: Condition; sort_order: number }[] }[]).map((k) => ({
      id: k.id,
      name: k.name,
      lines: [...k.item_kit_lines].sort((a, b) => a.sort_order - b.sort_order).map((l) => ({ itemId: l.item_id, qty: Number(l.qty), condition: l.condition })),
    })),
    recent: ((recent ?? []) as unknown as string[]) ?? [],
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
