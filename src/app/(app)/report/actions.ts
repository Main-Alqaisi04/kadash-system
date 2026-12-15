"use server";

import { randomUUID } from "node:crypto";
import { ActionError, check, closePending, userAction, type ActionResult } from "@/lib/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { storeThumb } from "@/lib/uploads";

/** Quick damage / loss report (Phase 4) and the incident follow-up. The database functions are the guard. */

const text = (v: unknown) => String(v ?? "").trim();

export async function createIncidentAction(form: FormData): Promise<ActionResult<{ id: string; docNo: string }>> {
  return userAction(
    (u) => u.isAdmin || u.access.has("reports.new"),
    async ({ supabase }) => {
      const kind = text(form.get("kind"));
      const item = text(form.get("item"));
      const qty = Number(text(form.get("qty")));
      const reason = text(form.get("reason"));
      if (kind !== "damaged" && kind !== "lost") throw new ActionError("اختر نوع البلاغ.");
      if (!item) throw new ActionError("اختر المادة.");
      if (!(qty > 0)) throw new ActionError("الكمية يجب أن تكون أكبر من صفر.");
      if (!reason) throw new ActionError("اكتب سبب التلف أو الفقد.");
      const photo = form.get("photo");
      let path: string | null = null;
      const admin = createAdminClient();
      if (photo instanceof File && photo.size > 0) {
        if (!photo.type.startsWith("image/")) throw new ActionError("الملف المرفق يجب أن يكون صورة.");
        if (photo.size > 5 * 1024 * 1024) throw new ActionError("الصورة أكبر من 5 ميغابايت.");
        path = `incident/${randomUUID()}.${(photo.type.split("/")[1] || "jpg").replace(/[^a-z0-9]/gi, "")}`;
        const up = await admin.storage.from("incident-photos").upload(path, Buffer.from(await photo.arrayBuffer()), { contentType: photo.type });
        if (up.error) throw new ActionError("تعذّر رفع الصورة. أعد المحاولة.");
        await storeThumb(admin, "incident-photos", path, form.get("thumb"));
      }
      const res = await supabase.rpc("create_incident", {
        p_kind: kind,
        p_item: item,
        p_qty: qty,
        p_shape: text(form.get("shape")) || null,
        p_size: text(form.get("size")) || null,
        p_occurred: text(form.get("date")) || null,
        p_reason: reason,
        p_comment: text(form.get("comment")) || null,
        p_photo: path,
      });
      if (res.error) {
        if (path) await admin.storage.from("incident-photos").remove([path]);
        throw res.error;
      }
      const d = res.data as { id: string; doc_no: string };
      return { id: d.id, docNo: d.doc_no };
    },
  );
}

export async function investigateIncidentAction(id: string): Promise<ActionResult> {
  return userAction(() => true, async ({ supabase }) => {
    check(await supabase.rpc("set_incident_status", { p_id: id, p_status: "investigating" }));
  });
}

export async function closeIncidentAction(input: {
  id: string;
  resolution: "written_off" | "found" | "no_action";
  holder: string | null;
  condition: string | null;
  note: string;
}): Promise<ActionResult<{ pending: boolean }>> {
  return userAction(() => true, async ({ supabase }) => {
    if (!text(input.note)) throw new ActionError("اكتب ملاحظة الإغلاق.");
    check(
      await supabase.rpc("close_incident", {
        p_id: input.id,
        p_resolution: input.resolution,
        p_holder: input.holder || null,
        p_condition: input.condition || null,
        p_note: text(input.note),
      }),
    );
    return { pending: await closePending(supabase, "incidents", input.id) };
  });
}
