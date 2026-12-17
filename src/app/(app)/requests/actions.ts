"use server";

import { ActionError, check, userAction, type ActionResult } from "@/lib/actions";
import type { RequestColor } from "@/lib/ui-labels";

/** Material requests (Phase 5): live color, approval, issue, close. */

const text = (v: unknown) => String(v ?? "").trim();
export type ReqLineInput = { itemId: string; qty: string };
export type Target = { scope: "apartment" | "floor"; id: string };
export type Preview = { color: RequestColor; lines: { itemId: string; qty: number; expected: number | null; cumBefore: number; pct: number | null; color: RequestColor }[] };

function lines(input: ReqLineInput[]) {
  const out = input.filter((l) => l.itemId && text(l.qty) !== "").map((l) => ({ item_id: l.itemId, qty: Number(l.qty) }));
  if (!out.length) throw new ActionError("أضف مادة واحدة على الأقل.");
  if (out.some((l) => !(l.qty > 0))) throw new ActionError("الكمية يجب أن تكون أكبر من صفر.");
  return out;
}
const args = (t: Target) => ({ p_scope: t.scope, p_apartment: t.scope === "apartment" ? t.id : null, p_floor: t.scope === "floor" ? t.id : null });

export async function previewRequestAction(target: Target, input: ReqLineInput[]): Promise<ActionResult<Preview>> {
  return userAction(() => true, async ({ supabase }) => {
    const ls = input.filter((l) => l.itemId && Number(l.qty) > 0).map((l) => ({ item_id: l.itemId, qty: Number(l.qty) }));
    if (!ls.length) return { color: "none" as RequestColor, lines: [] };
    const res = check(await supabase.rpc("preview_request", { ...args(target), p_lines: ls }));
    const d = res.data as { color: RequestColor; lines: { item_id: string; qty: number; expected: number | null; cum_before: number; pct: number | null; color: RequestColor }[] };
    return {
      color: d.color,
      lines: d.lines.map((l) => ({ itemId: l.item_id, qty: Number(l.qty), expected: l.expected == null ? null : Number(l.expected), cumBefore: Number(l.cum_before), pct: l.pct == null ? null : Number(l.pct), color: l.color })),
    };
  });
}

export async function createRequestAction(target: Target, input: ReqLineInput[], note: string): Promise<ActionResult<{ id: string; docNo: string; status: string; color: RequestColor }>> {
  return userAction(() => true, async ({ supabase }) => {
    const res = check(await supabase.rpc("create_request", { ...args(target), p_lines: lines(input), p_note: text(note) || null }));
    const d = res.data as { id: string; doc_no: string; status: string; color: RequestColor };
    return { id: d.id, docNo: d.doc_no, status: d.status, color: d.color };
  });
}

/** V3 R1-D: project → floor (optional) → items. */
export async function createRequestV3Action(projectId: string, floorId: string | null, input: ReqLineInput[], note: string, sendTo: string | null = null): Promise<ActionResult<{ id: string; docNo: string; status: string; color: RequestColor }>> {
  return userAction(() => true, async ({ supabase }) => {
    if (!projectId) throw new ActionError("اختر المشروع.");
    const res = check(await supabase.rpc("create_request_to", { p_project: projectId, p_floor: floorId || null, p_lines: lines(input), p_note: text(note) || null, p_send_to: sendTo || null }));
    const d = res.data as { id: string; doc_no: string; status: string; color: RequestColor };
    return { id: d.id, docNo: d.doc_no, status: d.status, color: d.color };
  });
}

export async function decideRequestAction(id: string, approve: boolean, note: string): Promise<ActionResult> {
  return userAction(() => true, async ({ supabase }) => {
    if (!approve && !text(note)) throw new ActionError("اكتب سبب الرفض.");
    check(await supabase.rpc("decide_request", { p_id: id, p_approve: approve, p_note: text(note) || null }));
  });
}

export async function issueRequestAction(id: string, from: string): Promise<ActionResult<{ docNo: string }>> {
  return userAction(() => true, async ({ supabase }) => {
    if (!from) throw new ActionError("اختر المستودع.");
    const res = check(await supabase.rpc("issue_request", { p_id: id, p_from: from }));
    return { docNo: (res.data as { doc_no: string }).doc_no };
  });
}

export async function closeRequestAction(id: string): Promise<ActionResult<{ color: RequestColor; outlier: boolean }>> {
  return userAction(() => true, async ({ supabase }) => {
    const res = check(await supabase.rpc("close_request", { p_id: id }));
    const d = res.data as { color: RequestColor; outlier: boolean };
    return { color: d.color, outlier: d.outlier };
  });
}

// ------------------------------------------------------------- rules (admin only: RLS + the screen)
export type RuleInput = { id?: string; itemId: string; scope: "apartment" | "floor"; typeId: string | null; projectId: string | null; expected: string; green: string; yellow: string; notes: string };

export async function saveRuleAction(input: RuleInput): Promise<ActionResult> {
  return userAction((u) => u.isAdmin, async ({ supabase }) => {
    const expected = Number(input.expected), green = Number(input.green), yellow = Number(input.yellow);
    if (!input.itemId) throw new ActionError("اختر المادة.");
    if (!(expected > 0)) throw new ActionError("الكمية المتوقعة يجب أن تكون أكبر من صفر.");
    if (!(green > 0) || !(yellow >= green)) throw new ActionError("حد الأصفر يجب ألا يقل عن حد الأخضر.");
    if (input.scope === "apartment" && !input.typeId) throw new ActionError("اختر نموذج الشقة.");
    const row = {
      item_id: input.itemId, scope: input.scope, apartment_type_id: input.scope === "apartment" ? input.typeId : null,
      project_id: input.projectId || null, expected_qty: expected, green_pct: Math.round(green), yellow_pct: Math.round(yellow), notes: text(input.notes) || null,
    };
    check(input.id ? await supabase.from("consumption_rules").update(row).eq("id", input.id) : await supabase.from("consumption_rules").insert(row));
  });
}

export async function deleteRuleAction(id: string): Promise<ActionResult> {
  return userAction((u) => u.isAdmin, async ({ supabase }) => {
    check(await supabase.from("consumption_rules").delete().eq("id", id));
  });
}

export async function copyRulesAction(from: string, to: string, overwrite: boolean): Promise<ActionResult<{ count: number }>> {
  return userAction((u) => u.isAdmin, async ({ supabase }) => {
    if (!from || !to) throw new ActionError("اختر النموذجين.");
    const res = check(await supabase.rpc("copy_rules", { p_from: from, p_to: to, p_overwrite: overwrite }));
    return { count: Number(res.data ?? 0) };
  });
}
