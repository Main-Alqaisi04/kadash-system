"use server";

import { ActionError, check, closePending, userAction, type ActionResult } from "@/lib/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { storeThumb } from "@/lib/uploads";
import type { Condition } from "@/lib/import/normalize";

/** Server actions of the custody workflows (Phase 3). The database functions are the real guard (RLS + checks). */

export type LineInput = { itemId: string; condition: Condition; qty: string };
export type DocResult = { id: string; docNo: string };
export type RespondResult = { status: "confirmed" | "partial" | "rejected"; docNo: string; id: string };

const CONDITIONS: Condition[] = ["new", "used", "damaged", "lost"];
const text = (v: unknown) => String(v ?? "").trim();
const everyone = () => true;

function toLines(lines: LineInput[]) {
  const out = lines
    .filter((l) => l.itemId && text(l.qty) !== "")
    .map((l) => {
      const qty = Number(l.qty);
      if (!(qty > 0)) throw new ActionError("الكمية يجب أن تكون أكبر من صفر.");
      if (!CONDITIONS.includes(l.condition)) throw new ActionError("اختر حالة المادة.");
      return { item_id: l.itemId, qty, condition: l.condition };
    });
  if (!out.length) throw new ActionError("أضف مادة واحدة على الأقل.");
  return out;
}

type RpcDoc = { id: string; doc_no: string };
const doc = (d: unknown): DocResult => ({ id: (d as RpcDoc).id, docNo: (d as RpcDoc).doc_no });

export async function receiveGoodsAction(input: {
  warehouseId: string;
  partyId: string | null;
  lines: LineInput[];
  notes: string;
}): Promise<ActionResult<DocResult>> {
  return userAction(everyone, async ({ supabase }) => {
    if (!input.warehouseId) throw new ActionError("اختر المستودع.");
    const res = check(
      await supabase.rpc("receive_goods", {
        p_warehouse: input.warehouseId,
        p_party: input.partyId || null,
        p_lines: toLines(input.lines),
        p_notes: text(input.notes) || null,
      }),
    );
    return doc(res.data);
  });
}

export type SendInput = {
  type: "issue" | "handover" | "return";
  fromHolder: string;
  toKind: "user" | "party" | "apartment" | "floor" | "warehouse";
  toRef: string;
  toProject: string | null;
  confirmer: string | null;
  chain: string | null;
  lines: LineInput[];
  notes: string;
  /** a material request this return belongs to */
  request?: string | null;
};

export async function sendTransferAction(input: SendInput): Promise<ActionResult<DocResult>> {
  return userAction(everyone, async ({ supabase }) => {
    if (!input.fromHolder) throw new ActionError("اختر العهدة التي تسلّم منها.");
    if (!input.toRef) throw new ActionError("اختر المستلم.");
    const res = check(
      await supabase.rpc("create_transfer", {
        p_type: input.type,
        p_from: input.fromHolder,
        p_to_kind: input.toKind,
        p_to_ref: input.toRef,
        p_to_project: input.toProject,
        p_confirmer: input.confirmer,
        p_chain: input.chain,
        p_lines: toLines(input.lines),
        p_notes: text(input.notes) || null,
        p_request: input.request ?? null,
      }),
    );
    return doc(res.data);
  });
}

/**
 * The receiver answers. FormData: id, decision (full|partial|reject), note, lines (JSON [{line_id, qty_received}]),
 * photo (optional image ≤ 5 MB). The photo is stored privately after the database accepted the answer.
 */
export async function respondTransferAction(form: FormData): Promise<ActionResult<RespondResult>> {
  return userAction(everyone, async ({ supabase }) => {
    const id = text(form.get("id"));
    const decision = text(form.get("decision"));
    const note = text(form.get("note"));
    let lines: unknown = [];
    try {
      lines = JSON.parse(text(form.get("lines")) || "[]");
    } catch {
      throw new ActionError("بيانات غير صالحة.");
    }
    const photo = form.get("photo");
    if (photo instanceof File && photo.size > 0) {
      if (!photo.type.startsWith("image/")) throw new ActionError("الملف المرفق يجب أن يكون صورة.");
      if (photo.size > 5 * 1024 * 1024) throw new ActionError("الصورة أكبر من 5 ميغابايت.");
    }
    const res = check(await supabase.rpc("respond_transfer", { p_id: id, p_decision: decision, p_lines: lines, p_note: note || null, p_photo: null }));
    const out = res.data as { status: RespondResult["status"]; doc_no: string };

    if (photo instanceof File && photo.size > 0 && out.status !== "confirmed") {
      // the answer is already saved and authorized; attach the evidence to the lines that came up short
      const admin = createAdminClient();
      const path = `${id}/${Date.now()}.${(photo.type.split("/")[1] || "jpg").replace(/[^a-z0-9]/gi, "")}`;
      const up = await admin.storage.from("transfer-photos").upload(path, Buffer.from(await photo.arrayBuffer()), { contentType: photo.type });
      if (!up.error) {
        await storeThumb(admin, "transfer-photos", path, form.get("thumb"));
        const { data: ls } = await admin.from("transfer_lines").select("id, qty, qty_received").eq("transfer_id", id);
        const short = (ls ?? []).filter((l) => Number(l.qty_received ?? l.qty) < Number(l.qty)).map((l) => l.id);
        if (short.length) await admin.from("transfer_lines").update({ photo_path: path }).in("id", short);
        await admin.from("incidents").update({ photo_path: path }).eq("transfer_id", id);
      }
    }
    return { status: out.status, docNo: out.doc_no, id };
  });
}

export type ChainContext = { originKind: string | null; originRef: string | null; originLabel: string | null; requester: string | null };

/** Where an operation's goods came from and who asked for them (return "to the same place", handover "to the requester"). */
export async function chainContextAction(chain: string): Promise<ActionResult<ChainContext>> {
  return userAction(everyone, async ({ supabase }) => {
    const { data } = await supabase.rpc("chain_context", { p_chain: chain });
    const d = data as { origin_kind: string | null; origin_ref: string | null; origin_label: string | null; requester: string | null } | null;
    return { originKind: d?.origin_kind ?? null, originRef: d?.origin_ref ?? null, originLabel: d?.origin_label ?? null, requester: d?.requester ?? null };
  });
}

export async function cancelTransferAction(id: string): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase }) => {
    check(await supabase.rpc("cancel_transfer", { p_id: id }));
  });
}

export async function reverseTransferAction(id: string, reason: string): Promise<ActionResult<DocResult>> {
  return userAction(everyone, async ({ supabase }) => {
    if (!text(reason)) throw new ActionError("اكتب سبب العكس.");
    return doc(check(await supabase.rpc("reverse_transfer", { p_id: id, p_reason: text(reason) })).data);
  });
}

export async function consumeAction(input: { holderId: string; lines: LineInput[]; notes: string }): Promise<ActionResult<DocResult>> {
  return userAction(everyone, async ({ supabase }) => {
    const res = check(
      await supabase.rpc("consume_goods", { p_holder: input.holderId, p_lines: toLines(input.lines), p_notes: text(input.notes) || null }),
    );
    return doc(res.data);
  });
}

export async function finishOperationAction(taskId: string): Promise<ActionResult<{ pending: boolean }>> {
  return userAction(everyone, async ({ supabase }) => {
    check(await supabase.rpc("finish_operation", { p_task: taskId }));
    return { pending: await closePending(supabase, "tasks", taskId) };
  });
}

export async function completeTaskAction(taskId: string): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase }) => {
    check(await supabase.rpc("complete_task", { p_task: taskId }));
  });
}

export async function confirmersAction(projectId: string): Promise<ActionResult<{ id: string; name: string; role: string }[]>> {
  return userAction(everyone, async ({ supabase }) => {
    const res = check(await supabase.rpc("project_confirmers", { p_project: projectId }));
    return ((res.data ?? []) as { id: string; full_name: string; role_name: string }[]).map((u) => ({ id: u.id, name: u.full_name, role: u.role_name }));
  });
}

// ---- admin / custody.edit ---------------------------------------------------------------------------------------

export async function adminCorrectAction(input: {
  holderId: string;
  itemId: string;
  condition: Condition;
  delta: string;
  reason: string;
}): Promise<ActionResult<DocResult>> {
  return userAction(everyone, async ({ supabase }) => {
    const delta = Number(input.delta);
    if (!input.holderId || !input.itemId) throw new ActionError("اختر الجهة والمادة.");
    if (!delta) throw new ActionError("اكتب الفرق: موجب للإضافة وسالب للخصم.");
    if (!text(input.reason)) throw new ActionError("اكتب سبب التصحيح.");
    const res = check(
      await supabase.rpc("admin_correct", {
        p_holder: input.holderId,
        p_item: input.itemId,
        p_cond: input.condition,
        p_delta: delta,
        p_reason: text(input.reason),
      }),
    );
    return doc(res.data);
  });
}

export async function custodyMoveAction(input: {
  fromHolder: string;
  toKind: "user" | "party" | "warehouse" | "apartment" | "floor";
  toRef: string;
  toProject: string | null;
  lines: LineInput[];
  reason: string;
}): Promise<ActionResult<DocResult>> {
  return userAction(everyone, async ({ supabase }) => {
    if (!input.fromHolder || !input.toRef) throw new ActionError("اختر الجهتين.");
    if (!text(input.reason)) throw new ActionError("اكتب سبب النقل.");
    const res = check(
      await supabase.rpc("custody_move_to", {
        p_from: input.fromHolder,
        p_to_kind: input.toKind,
        p_to_ref: input.toRef,
        p_to_project: input.toProject,
        p_lines: toLines(input.lines),
        p_reason: text(input.reason),
      }),
    );
    return doc(res.data);
  });
}

export async function markNotificationsReadAction(): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase, user }) => {
    check(await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null));
  });
}

// V2 B4: "استلمت من جهة خارجية" and an item typed on the spot (awaiting admin review) ------------------------------
export async function receiveExternalAction(input: { partyId: string; lines: LineInput[]; notes: string }): Promise<ActionResult<DocResult>> {
  return userAction(everyone, async ({ supabase }) => {
    if (!input.partyId) throw new ActionError("اختر الجهة الخارجية.");
    const res = check(await supabase.rpc("receive_external", { p_party: input.partyId, p_lines: toLines(input.lines), p_notes: text(input.notes) || null }));
    return doc(res.data);
  });
}

export async function createPendingItemAction(input: { name: string; unitId: string; itemClass: "consumable" | "tool" }): Promise<ActionResult<string>> {
  return userAction(everyone, async ({ supabase }) => {
    if (!text(input.name)) throw new ActionError("اكتب اسم المادة.");
    if (!input.unitId) throw new ActionError("اختر الوحدة.");
    const res = check(await supabase.rpc("create_pending_item", { p_name: text(input.name), p_unit: input.unitId, p_class: input.itemClass }));
    return res.data as string;
  });
}

/** Optional proof photo of a handover ("إرفاق صورة الإثبات"): stored privately, linked to the transfer the caller created. */
export async function attachProofAction(form: FormData): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase, user }) => {
    const id = text(form.get("id"));
    const photo = form.get("photo");
    if (!(photo instanceof File) || photo.size === 0) throw new ActionError("لا توجد صورة.");
    if (!photo.type.startsWith("image/")) throw new ActionError("الملف المرفق يجب أن يكون صورة.");
    if (photo.size > 5 * 1024 * 1024) throw new ActionError("الصورة أكبر من 5 ميغابايت.");
    const { data } = check(await supabase.from("transfers").select("id, created_by").eq("id", id).maybeSingle());
    if (!data || data.created_by !== user.id) throw new ActionError("لا يمكنك إرفاق صورة بهذه الحركة.");
    const admin = createAdminClient();
    const path = `${id}/proof-${Date.now()}.${(photo.type.split("/")[1] || "jpg").replace(/[^a-z0-9]/gi, "")}`;
    const up = await admin.storage.from("transfer-photos").upload(path, Buffer.from(await photo.arrayBuffer()), { contentType: photo.type });
    if (up.error) throw new ActionError("تعذر رفع الصورة.");
    await storeThumb(admin, "transfer-photos", path, form.get("thumb"));
    await admin.from("transfers").update({ proof_path: path }).eq("id", id);
  });
}

/** Supplier receipt (R1 72): one invoice photo added to the receipt the caller created (call once per photo). */
export async function attachInvoiceAction(form: FormData): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase, user }) => {
    const id = text(form.get("id"));
    const photo = form.get("photo");
    if (!(photo instanceof File) || photo.size === 0 || !photo.type.startsWith("image/")) throw new ActionError("لا توجد صورة.");
    if (photo.size > 5 * 1024 * 1024) throw new ActionError("الصورة أكبر من 5 ميغابايت.");
    const { data } = check(await supabase.from("transfers").select("id, created_by, invoice_paths").eq("id", id).maybeSingle());
    if (!data || data.created_by !== user.id) throw new ActionError("لا يمكنك إرفاق صورة بهذه الحركة.");
    const admin = createAdminClient();
    const path = `${id}/invoice-${Date.now()}-${Math.floor(Math.random() * 1e4)}.${(photo.type.split("/")[1] || "jpg").replace(/[^a-z0-9]/gi, "")}`;
    const up = await admin.storage.from("transfer-photos").upload(path, Buffer.from(await photo.arrayBuffer()), { contentType: photo.type });
    if (up.error) throw new ActionError("تعذر رفع الصورة.");
    await admin.from("transfers").update({ invoice_paths: [...((data.invoice_paths as string[]) ?? []), path].slice(0, 10) }).eq("id", id);
  });
}

/** Quick add of a supplier from the receipt form. */
export async function addSupplierAction(name: string): Promise<ActionResult<{ id: string; name: string }>> {
  // a keeper who may receive goods may add a supplier even without catalog-edit rights (the catalog policy would refuse him)
  return userAction((u) => u.isAdmin || u.access.has("warehouse.receive"), async () => {
    const n = text(name);
    if (n.length < 2) throw new ActionError("اكتب اسم المورّد.");
    const admin = createAdminClient();
    const { data: ex } = await admin.from("external_parties").select("id, name").eq("kind", "supplier").ilike("name", n.replace(/[%_]/g, "\\$&")).maybeSingle();
    if (ex) return { id: ex.id as string, name: ex.name as string };
    const { data, error } = await admin.from("external_parties").insert({ name: n, kind: "supplier" }).select("id, name").single();
    if (error) throw error;
    return { id: data.id as string, name: data.name as string };
  });
}

/** V3 R1-C: the keeper takes goods back from a person; confirmed at once (no task on the person). */
export async function takeBackAction(input: { warehouseId: string; fromHolder: string; lines: LineInput[]; notes: string }): Promise<ActionResult<DocResult>> {
  return userAction(everyone, async ({ supabase }) => {
    const res = check(await supabase.rpc("take_back", { p_warehouse: input.warehouseId, p_from_holder: input.fromHolder, p_lines: toLines(input.lines), p_notes: text(input.notes) || null }));
    return doc(res.data);
  });
}

export type PersonCustody = { holderId: string; projectName: string | null; itemId: string; name: string; unit: string; decimal: boolean; condition: Condition; qty: number }[];

export async function personCustodyAction(userId: string): Promise<ActionResult<PersonCustody>> {
  return userAction(everyone, async ({ supabase }) => {
    if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new ActionError("اختر الشخص.");
    const { data, error } = await supabase.rpc("person_stock", { p_user: userId });
    if (error) throw error;
    const rows = (data ?? []) as { holder_id: string; project_name: string | null; item_id: string; condition: Condition; qty: number | string }[];
    const ids = [...new Set(rows.map((r) => r.item_id))];
    const { data: items } = ids.length ? await supabase.from("items").select("id, name, units(name, allow_decimal)").in("id", ids) : { data: [] };
    const byId = new Map(((items ?? []) as unknown as { id: string; name: string; units: { name: string; allow_decimal: boolean } | null }[]).map((i) => [i.id, i]));
    return rows
      .map((r) => ({ holderId: r.holder_id, projectName: r.project_name, itemId: r.item_id, name: byId.get(r.item_id)?.name ?? "—", unit: byId.get(r.item_id)?.units?.name ?? "", decimal: !!byId.get(r.item_id)?.units?.allow_decimal, condition: r.condition, qty: Number(r.qty) }))
      .sort((a, b) => a.name.localeCompare(b.name, "ar"));
  });
}

/** V3 R1-F: the admin closes a shortage: "found" (delivered to the receiver) or "loss" on a chosen person (default: the sender). */
export async function closeShortageAction(id: string, resolution: "found" | "loss", userId: string | null, note: string): Promise<ActionResult> {
  return userAction((u) => u.isAdmin, async ({ supabase }) => {
    if (resolution !== "found" && resolution !== "loss") throw new ActionError("اختر طريقة الإغلاق.");
    if (userId && !/^[0-9a-f-]{36}$/i.test(userId)) throw new ActionError("اختر الشخص.");
    check(await supabase.rpc("close_shortage", { p_id: id, p_resolution: resolution, p_user: userId || null, p_note: text(note) || null }));
  });
}

/** The units for the «مادة جديدة» dialog (loaded when it opens). */
export async function listUnitsAction(): Promise<ActionResult<{ id: string; name: string; decimal: boolean }[]>> {
  return userAction(everyone, async ({ supabase }) => {
    const { data, error } = await supabase.from("units").select("id, name, allow_decimal").eq("active", true).order("sort");
    if (error) throw error;
    return (data ?? []).map((u) => ({ id: u.id as string, name: u.name as string, decimal: !!u.allow_decimal }));
  });
}
