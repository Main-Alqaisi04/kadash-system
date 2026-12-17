"use server";

import { ActionError, adminAction, canEditCatalog, check, userAction, type ActionResult } from "@/lib/actions";
import { getHolders, getStock } from "@/lib/data/stock";
import { normalizeName } from "@/lib/import/normalize";
import type { ItemClass } from "@/lib/ui-labels";
import { getCurrentUser } from "@/lib/auth";

const CLASSES: ItemClass[] = ["consumable", "tool"];
const t = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ");

export type ItemInput = {
  id?: string;
  name: string;
  itemClass: ItemClass;
  category: string;
  unitId: string;
  shape: string;
  size: string;
  estPrice: string;
  notes: string;
  active: boolean;
  conversions: { unitId: string; factor: string }[];
};

export async function saveItemAction(input: ItemInput): Promise<ActionResult<string>> {
  return userAction(canEditCatalog, async ({ supabase, user }) => {
    const name = t(input.name);
    if (!name) throw new ActionError("اكتب اسم المادة");
    if (!CLASSES.includes(input.itemClass)) throw new ActionError("اختر نوع المادة");
    if (!input.unitId) throw new ActionError("اختر الوحدة");
    const price = t(input.estPrice) ? Number(input.estPrice) : null;
    if (price !== null && !(price >= 0)) throw new ActionError("السعر رقم");
    const conversions = input.conversions
      .filter((c) => c.unitId && t(c.factor))
      .map((c) => ({ unit_id: c.unitId, factor: Number(c.factor) }));
    if (conversions.some((c) => !(c.factor > 0))) throw new ActionError("معامل التحويل رقم أكبر من صفر");
    if (conversions.some((c) => c.unit_id === input.unitId)) throw new ActionError("وحدة التعبئة لا تكون نفس وحدة المادة");
    if (new Set(conversions.map((c) => c.unit_id)).size !== conversions.length) throw new ActionError("كل وحدة تعبئة مرة واحدة");

    // the group is the source of truth for the category text: find or create it by name
    const catName = t(input.category) || null;
    let groupId: string | null = null;
    if (catName) {
      const { data: g } = check(await supabase.from("item_groups").select("id").eq("name", catName).maybeSingle());
      groupId = g?.id ?? check(await supabase.from("item_groups").insert({ name: catName }).select("id").single()).data!.id;
    }
    const row = {
      name,
      item_class: input.itemClass,
      category: catName,
      group_id: groupId,
      unit_id: input.unitId,
      shape: t(input.shape) || null,
      size: t(input.size) || null,
      est_price: price,
      notes: t(input.notes) || null,
      active: input.active,
    };
    let id = input.id;
    if (id) {
      // fixing the unit of an item with movements (حبة ← زوج) is the admin's call; the movement lines follow it
      const { data: cur } = check(await supabase.from("items").select("unit_id").eq("id", id).single());
      if (cur!.unit_id !== input.unitId) {
        const { count } = check(await supabase.from("transfer_lines").select("id", { count: "exact", head: true }).eq("item_id", id));
        if (count) {
          if (!user.isAdmin) throw new ActionError("تغيير وحدة مادة لها حركات من صلاحية الأدمن.");
          check(await supabase.rpc("change_item_unit", { p_item: id, p_unit: input.unitId, p_reason: "تصحيح وحدة المادة" }));
        }
      }
      check(await supabase.from("items").update(row).eq("id", id));
    } else {
      const { data } = check(await supabase.from("items").insert(row).select("id").single());
      id = data!.id as string;
    }
    const { data: existing } = check(await supabase.from("unit_conversions").select("id, unit_id, factor").eq("item_id", id));
    const keep = new Set(conversions.map((c) => c.unit_id));
    const remove = (existing ?? []).filter((e) => !keep.has(e.unit_id)).map((e) => e.id);
    if (remove.length) check(await supabase.from("unit_conversions").delete().in("id", remove));
    for (const c of conversions) {
      const e = (existing ?? []).find((x) => x.unit_id === c.unit_id);
      if (!e) check(await supabase.from("unit_conversions").insert({ item_id: id, ...c }));
      else if (Number(e.factor) !== c.factor) check(await supabase.from("unit_conversions").update({ factor: c.factor }).eq("id", e.id));
    }
    return id;
  });
}

export async function setItemsClassAction(ids: string[], itemClass: ItemClass): Promise<ActionResult<number>> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    if (!CLASSES.includes(itemClass) || !ids.length) throw new ActionError("اختر المواد والنوع");
    check(await supabase.from("items").update({ item_class: itemClass }).in("id", ids).neq("item_class", itemClass));
    return ids.length;
  });
}

/** Bulk "change group" for the selected items (the group is found or created by name, like in the item sheet). */
export async function setItemsGroupAction(ids: string[], groupName: string): Promise<ActionResult<number>> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    const name = t(groupName);
    if (!ids.length || !name) throw new ActionError("اختر المواد والمجموعة");
    const { data: g } = check(await supabase.from("item_groups").select("id").eq("name", name).maybeSingle());
    const groupId = g?.id ?? check(await supabase.from("item_groups").insert({ name }).select("id").single()).data!.id;
    check(await supabase.from("items").update({ group_id: groupId, category: name }).in("id", ids));
    return ids.length;
  });
}

export async function setItemsActiveAction(ids: string[], active: boolean): Promise<ActionResult<number>> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    if (!ids.length) throw new ActionError("اختر المواد");
    check(await supabase.from("items").update({ active }).in("id", ids).neq("active", active));
    return ids.length;
  });
}

export async function deleteItemAction(id: string): Promise<ActionResult> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    const { count } = check(await supabase.from("transfer_lines").select("id", { count: "exact", head: true }).eq("item_id", id));
    if (count) throw new ActionError("للمادة حركات عهدة فلا تُحذف. أوقفها بدلاً من ذلك.");
    check(await supabase.from("items").delete().eq("id", id));
  });
}

export type ImportItemRow = { name: string; itemClass: ItemClass; category: string; unit: string; shape: string; size: string; notes: string };

/** From our own template. Existing names are skipped, never overwritten. */
export async function importItemsAction(rows: ImportItemRow[]): Promise<ActionResult<{ created: number; skipped: number }>> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    if (!rows.length) throw new ActionError("لا توجد صفوف صالحة");
    if (rows.length > 2000) throw new ActionError("الحد 2000 صف في الملف الواحد");
    const [{ data: units }, { data: items }] = await Promise.all([
      supabase.from("units").select("id, name"),
      supabase.from("items").select("normalized_name"),
    ]);
    const unitId = new Map((units ?? []).map((u) => [u.name, u.id as string]));
    const have = new Set((items ?? []).map((i) => i.normalized_name as string));
    const insert = [];
    for (const r of rows) {
      const n = normalizeName(r.name);
      if (!n || have.has(n)) continue;
      const u = unitId.get(t(r.unit));
      if (!u || !CLASSES.includes(r.itemClass)) throw new ActionError(`صف غير صالح: ${r.name}`);
      have.add(n);
      insert.push({
        name: t(r.name),
        item_class: r.itemClass,
        category: t(r.category) || null,
        unit_id: u,
        shape: t(r.shape) || null,
        size: t(r.size) || null,
        notes: t(r.notes) || null,
        source: "import",
      });
    }
    if (insert.length) check(await supabase.from("items").insert(insert));
    return { created: insert.length, skipped: rows.length - insert.length };
  });
}

export type UnitInput = { id?: string; name: string; aliases: string; allowDecimal: boolean; active: boolean };

export async function saveUnitAction(input: UnitInput): Promise<ActionResult> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    const name = t(input.name);
    if (!name) throw new ActionError("اكتب اسم الوحدة");
    const aliases = [...new Set(input.aliases.split(/[،,\n]/).map(t).filter((a) => a && a !== name))];
    const row = { name, aliases, allow_decimal: input.allowDecimal, active: input.active };
    if (input.id) check(await supabase.from("units").update(row).eq("id", input.id));
    else check(await supabase.from("units").insert(row));
  });
}

export async function deleteUnitAction(id: string): Promise<ActionResult> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    check(await supabase.from("units").delete().eq("id", id));
  });
}

export type ItemLocation = { holder: string; role: string; project: string | null; condition: string; qty: number };

/** "أين توجد": the item's balance per holder, limited by RLS to what the user may see. */
export async function itemLocationsAction(itemId: string): Promise<ActionResult<ItemLocation[]>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "انتهت الجلسة. سجّل الدخول من جديد." };
  try {
    const [rows, holders] = await Promise.all([getStock({ itemId }), getHolders()]);
    return {
      ok: true,
      data: rows
        .map((r) => {
          const h = holders.get(r.holderId);
          return { holder: h?.name ?? "—", role: h?.roleName ?? "", project: h?.projectName ?? null, condition: r.condition, qty: r.qty };
        })
        .sort((a, b) => (a.project ?? "").localeCompare(b.project ?? "", "ar", { numeric: true }) || a.holder.localeCompare(b.holder, "ar")),
    };
  } catch {
    return { ok: false, error: "تعذر تحميل الأرصدة. أعد المحاولة." };
  }
}

export type ToolInput = { itemId: string; serialNo: string; condition: "new" | "used" | "damaged" | "lost"; notes: string };

export async function addToolAction(input: ToolInput): Promise<ActionResult> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    if (!input.itemId) throw new ActionError("اختر المادة");
    const serial = t(input.serialNo);
    if (!serial) throw new ActionError("اكتب الرقم التسلسلي");
    check(await supabase.from("tools").insert({ item_id: input.itemId, serial_no: serial, condition: input.condition, notes: t(input.notes) || null }));
  });
}

export async function deleteToolAction(id: string): Promise<ActionResult> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    check(await supabase.from("tools").delete().eq("id", id));
  });
}

// V2 B1/B4: groups, review of items typed on the spot, balance correction ----------------------------------------------
export async function saveGroupAction(input: { id?: string; name: string }): Promise<ActionResult> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    const name = t(input.name);
    if (!name) throw new ActionError("اكتب اسم المجموعة");
    if (input.id) check(await supabase.from("item_groups").update({ name }).eq("id", input.id));
    else check(await supabase.from("item_groups").insert({ name }));
  });
}

// V3 R1-E.24: ready kits (قوائم جاهزة), created by the admin ----------------------------------------------------------
export async function saveKitAction(input: { id?: string; name: string; lines: { itemId: string; qty: string; condition: "new" | "used" | "damaged" }[] }): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const name = t(input.name);
    if (!name) throw new ActionError("اكتب اسم القائمة");
    const lines = (input.lines ?? []).filter((l) => l.itemId).map((l) => ({ item_id: l.itemId, qty: Number(l.qty), condition: l.condition }));
    if (!lines.length) throw new ActionError("أضف مادة واحدة على الأقل.");
    if (lines.some((l) => !(l.qty > 0) || !["new", "used", "damaged"].includes(l.condition))) throw new ActionError("راجع الكميات والحالات.");
    let id = input.id;
    if (id) check(await supabase.from("item_kits").update({ name }).eq("id", id));
    else {
      const ins = await supabase.from("item_kits").insert({ name }).select("id").single();
      check(ins);
      id = ins.data!.id;
    }
    check(await supabase.from("item_kit_lines").delete().eq("kit_id", id!));
    check(await supabase.from("item_kit_lines").insert(lines.map((l, i) => ({ ...l, kit_id: id!, sort_order: i }))));
  });
}

export async function deleteKitAction(id: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("item_kits").delete().eq("id", id));
  });
}

export async function deleteGroupAction(id: string): Promise<ActionResult> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    check(await supabase.from("items").update({ group_id: null, category: null }).eq("group_id", id));
    check(await supabase.from("item_groups").delete().eq("id", id));
  });
}

export async function approveItemAction(id: string, name: string): Promise<ActionResult> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    check(await supabase.rpc("approve_item", { p_id: id, p_name: t(name) || null }));
  });
}

export async function mergeItemsAction(from: string, into: string): Promise<ActionResult> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    if (!into) throw new ActionError("اختر المادة التي تُدمج فيها");
    check(await supabase.rpc("merge_items", { p_from: from, p_into: into }));
  });
}

/** Set a holder's balance of one item to a number by adding a correction movement (never editing the old ones). */
export async function correctBalanceAction(input: { holderId: string; itemId: string; condition: string; newQty: string; reason: string }): Promise<ActionResult> {
  return userAction(canEditCatalog, async ({ supabase }) => {
    const q = Number(input.newQty);
    if (!(q >= 0) || input.newQty === "") throw new ActionError("اكتب الرصيد الصحيح (رقم)");
    check(await supabase.rpc("correct_balance", { p_holder: input.holderId, p_item: input.itemId, p_cond: input.condition, p_new_qty: q, p_reason: t(input.reason) }));
  });
}
