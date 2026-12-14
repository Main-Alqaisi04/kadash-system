import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Condition } from "@/lib/import/normalize";

/**
 * Custody balances (v_stock) and holders. Everything runs as the signed-in user:
 * RLS (can_see_holder) decides which holders and balances he sees.
 */

import type { ItemClass } from "@/lib/ui-labels";
export type { ItemClass };
export type HolderKind = "warehouse" | "user" | "party" | "apartment" | "floor" | "loss";

export type HolderInfo = {
  id: string;
  kind: HolderKind;
  name: string;
  /** role for a person, "مقاول" for a contractor, "مستودع" for a warehouse */
  roleName: string;
  roleKey: string | null;
  userId: string | null;
  partyId: string | null;
  warehouseId: string | null;
  projectId: string | null;
  projectName: string | null;
};

export type StockRow = {
  holderId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  itemClass: ItemClass;
  unitName: string;
  condition: Condition;
  qty: number;
  groupName: string | null;
};

type HolderDb = {
  id: string;
  kind: HolderKind;
  user_id: string | null;
  party_id: string | null;
  warehouse_id: string | null;
  project_id: string | null;
  users: { full_name: string; roles: { key: string; name_ar: string } | null } | null;
  external_parties: { name: string; kind: string } | null;
  warehouses: { name: string } | null;
  projects: { name: string } | null;
  apartments: { number: string } | null;
  floors: { number: number } | null;
};

export const getHolders = cache(async (): Promise<Map<string, HolderInfo>> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("holders")
    .select(
      "id, kind, user_id, party_id, warehouse_id, project_id, users(full_name, roles(key, name_ar)), external_parties(name, kind), warehouses(name), projects(name), apartments(number), floors(number)",
    );
  if (error) throw error;
  const map = new Map<string, HolderInfo>();
  for (const h of (data ?? []) as unknown as HolderDb[]) {
    map.set(h.id, {
      id: h.id,
      kind: h.kind,
      name: h.users?.full_name ?? h.external_parties?.name ?? h.warehouses?.name ??
        (h.apartments ? `شقة ${h.apartments.number}` : h.floors ? `طابق ${h.floors.number}` : null) ??
        (h.kind === "loss" ? "فاقد قيد التحقيق" : "—"),
      roleName:
        h.kind === "user"
          ? (h.users?.roles?.name_ar ?? "موظف")
          : h.kind === "party"
            ? h.external_parties?.kind === "contractor"
              ? "مقاول"
              : "مورد"
            : h.kind === "warehouse"
              ? "مستودع"
              : h.kind === "apartment"
                ? "شقة"
                : h.kind === "floor"
                  ? "طابق"
                  : "",
      roleKey: h.users?.roles?.key ?? null,
      userId: h.user_id,
      partyId: h.party_id,
      warehouseId: h.warehouse_id,
      projectId: h.project_id,
      projectName: h.projects?.name ?? null,
    });
  }
  return map;
});

export type ItemInfo = {
  id: string;
  code: string;
  name: string;
  itemClass: ItemClass;
  unitId: string;
  unitName: string;
  groupName: string | null;
};

export const getItemIndex = cache(async (): Promise<Map<string, ItemInfo>> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("items").select("id, code, name, item_class, unit_id, units(name), item_groups(name)");
  if (error) throw error;
  type Row = { id: string; code: string; name: string; item_class: ItemClass; unit_id: string; units: { name: string } | null; item_groups: { name: string } | null };
  return new Map(
    ((data ?? []) as unknown as Row[]).map((i) => [
      i.id,
      { id: i.id, code: i.code, name: i.name, itemClass: i.item_class, unitId: i.unit_id, unitName: i.units?.name ?? "", groupName: i.item_groups?.name ?? null },
    ]),
  );
});

/** All balances the user may see (optionally for some holders or one item). */
export async function getStock(opts: { holderIds?: string[]; itemId?: string } = {}): Promise<StockRow[]> {
  const supabase = await createClient();
  let q = supabase.from("v_stock").select("holder_id, item_id, condition, qty");
  if (opts.itemId) q = q.eq("item_id", opts.itemId);
  if (opts.holderIds) {
    if (!opts.holderIds.length) return [];
    q = q.in("holder_id", opts.holderIds);
  }
  const [{ data, error }, items] = await Promise.all([q, getItemIndex()]);
  if (error) throw error;
  type Row = { holder_id: string; item_id: string; condition: Condition; qty: number | string };
  return ((data ?? []) as Row[])
    .map((r) => {
      const it = items.get(r.item_id);
      return {
        holderId: r.holder_id,
        itemId: r.item_id,
        itemCode: it?.code ?? "",
        itemName: it?.name ?? "—",
        itemClass: it?.itemClass ?? "asset",
        unitName: it?.unitName ?? "",
        groupName: it?.groupName ?? null,
        condition: r.condition,
        qty: Number(r.qty),
      };
    })
    .sort((a, b) => a.itemName.localeCompare(b.itemName, "ar"));
}

/** Holders of one user (one per project). */
export async function holdersOfUser(userId: string): Promise<HolderInfo[]> {
  const all = await getHolders();
  return [...all.values()].filter((h) => h.userId === userId);
}

/** Units that can be added up as pieces on the dashboard (meters cannot). */
export const COUNTABLE_UNITS = new Set(["حبة", "زوج", "لوح", "طقم", "وحدة"]);
