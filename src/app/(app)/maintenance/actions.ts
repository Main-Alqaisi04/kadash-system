"use server";

import { ActionError, check, closePending, userAction, type ActionResult } from "@/lib/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { storeThumb } from "@/lib/uploads";

/** Maintenance actions (Phase 6). The database functions are the real guard (RLS + checks). */

const text = (v: unknown) => String(v ?? "").trim();
const everyone = () => true;

export async function createInternalTicketAction(input: { projectId: string; apartmentNo: string; address: string; problem: string; description: string; urgent: boolean }): Promise<ActionResult<{ id: string; ticketNo: string }>> {
  return userAction(everyone, async ({ supabase }) => {
    if (!input.projectId) throw new ActionError("اختر المشروع.");
    if (!text(input.problem)) throw new ActionError("اختر نوع العطل.");
    if (!text(input.description)) throw new ActionError("اكتب وصف العطل.");
    const res = check(
      await supabase.rpc("create_internal_ticket", {
        p_project: input.projectId, p_apartment: null, p_apt_no: text(input.apartmentNo) || null, p_address: text(input.address) || null,
        p_problem: text(input.problem), p_desc: text(input.description), p_urgent: input.urgent,
      }),
    );
    const d = res.data as { id: string; ticket_no: string };
    return { id: d.id, ticketNo: d.ticket_no };
  });
}

export type Staff = { id: string; name: string; role: string };
export async function staffListAction(all: boolean): Promise<ActionResult<Staff[]>> {
  return userAction(everyone, async ({ supabase }) => {
    const res = check(await supabase.rpc("staff_list", { p_all: all }));
    return ((res.data ?? []) as { id: string; full_name: string; role_name: string }[]).map((u) => ({ id: u.id, name: u.full_name, role: u.role_name }));
  });
}

export async function assignTicketAction(id: string, userId: string, notes: string): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase }) => {
    if (!userId) throw new ActionError("اختر الموظف.");
    check(await supabase.rpc("assign_ticket", { p_id: id, p_user: userId, p_notes: text(notes) || null, p_due: null }));
  });
}

export async function linkTicketApartmentAction(id: string, apartmentId: string): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase }) => {
    if (!apartmentId) throw new ActionError("اختر الشقة.");
    check(await supabase.rpc("link_ticket_apartment", { p_id: id, p_apartment: apartmentId }));
  });
}

export async function startTicketAction(id: string): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase }) => {
    check(await supabase.rpc("start_ticket", { p_id: id }));
  });
}

/** Before / after photos of the technician. The file is stored first, then the database checks who may attach it. */
export async function uploadJobPhotosAction(form: FormData): Promise<ActionResult<{ count: number }>> {
  return userAction(everyone, async ({ supabase }) => {
    const id = text(form.get("id"));
    const kind = text(form.get("kind"));
    if (kind !== "before" && kind !== "after") throw new ActionError("نوع الصورة غير صحيح.");
    const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 5);
    if (!files.length) throw new ActionError("اختر صورة واحدة على الأقل.");
    for (const f of files) {
      if (!f.type.startsWith("image/")) throw new ActionError("الملف المرفق يجب أن يكون صورة.");
      if (f.size > 5 * 1024 * 1024) throw new ActionError("الصورة أكبر من 5 ميغابايت.");
    }
    const admin = createAdminClient();
    let n = 0;
    const thumbs = form.getAll("thumbs");
    for (const f of files) {
      const path = `${id}/${kind}-${Date.now()}-${++n}.${(f.type.split("/")[1] || "jpg").replace(/[^a-z0-9]/gi, "")}`;
      // the database function refuses (not assigned / wrong state) before anything stays attached
      const probe = await supabase.rpc("add_ticket_photo", { p_id: id, p_kind: kind, p_path: path });
      if (probe.error) throw probe.error;
      const up = await admin.storage.from("ticket-photos").upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type });
      if (up.error) {
        await admin.from("ticket_photos").delete().eq("path", path);
        throw new ActionError("تعذّر رفع الصورة. أعد المحاولة.");
      }
      await storeThumb(admin, "ticket-photos", path, thumbs[n - 1]);
    }
    return { count: files.length };
  });
}

/** The customer's signature (a PNG drawn on the phone) for the technician's own job. */
export async function uploadSignatureAction(form: FormData): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase, user }) => {
    const id = text(form.get("id"));
    const sig = form.get("signature");
    if (!(sig instanceof File) || sig.size === 0 || sig.type !== "image/png") throw new ActionError("لا يوجد توقيع.");
    if (sig.size > 500 * 1024) throw new ActionError("التوقيع كبير جداً.");
    const { data } = check(await supabase.from("maintenance_tickets").select("id, assigned_to, status").eq("id", id).maybeSingle());
    if (!data || (data.assigned_to !== user.id && !user.isAdmin) || data.status !== "in_progress") throw new ActionError("لا يمكنك توقيع هذه المهمة الآن.");
    const admin = createAdminClient();
    const path = `${id}/signature-${Date.now()}.png`;
    const up = await admin.storage.from("ticket-photos").upload(path, Buffer.from(await sig.arrayBuffer()), { contentType: "image/png" });
    if (up.error) throw new ActionError("تعذّر حفظ التوقيع.");
    await admin.from("maintenance_tickets").update({ signature_path: path }).eq("id", id);
  });
}

export async function completeTicketAction(id: string, summary: string, materials: { itemId: string; condition: string; qty: string }[], skipReason = ""): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase }) => {
    const lines = materials.filter((m) => m.itemId && text(m.qty) !== "").map((m) => {
      if (!(Number(m.qty) > 0)) throw new ActionError("الكمية يجب أن تكون أكبر من صفر.");
      return { item_id: m.itemId, qty: Number(m.qty), condition: m.condition };
    });
    check(await supabase.rpc("complete_ticket", { p_id: id, p_summary: text(summary), p_materials: lines, p_skip_reason: text(skipReason) || null }));
  });
}

export async function closeTicketAction(id: string): Promise<ActionResult<{ pending: boolean }>> {
  return userAction(everyone, async ({ supabase }) => {
    check(await supabase.rpc("close_ticket", { p_id: id }));
    return { pending: await closePending(supabase, "maintenance_tickets", id) };
  });
}
