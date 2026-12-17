"use server";

import { createHash, randomBytes } from "node:crypto";
import { cleanForms, type PortalForm } from "@/lib/portal-forms";
import { ActionError, adminAction, check, userAction, type ActionResult } from "@/lib/actions";

/** Customer portal administration (Phase 11). */

const text = (v: unknown) => String(v ?? "").trim();

/** New public link: the old one stops at once. The token is shown once (only its hash is stored). */
export async function generatePortalLinkAction(forms: PortalForm[]): Promise<ActionResult<{ token: string }>> {
  return adminAction(async ({ supabase }) => {
    const chosen = cleanForms(forms);
    if (!chosen.length) throw new ActionError("اختر نموذجاً واحداً على الأقل.");
    const token = randomBytes(24).toString("base64url");
    check(await supabase.from("portal_links").update({ active: false, revoked_at: new Date().toISOString() }).eq("active", true));
    check(await supabase.from("portal_links").insert({ token_hash: createHash("sha256").update(token).digest("hex"), active: true, forms: chosen }));
    return { token };
  });
}

/** Change the forms the active general link offers (the link itself stays the same). */
export async function setPortalLinkFormsAction(forms: PortalForm[]): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const chosen = cleanForms(forms);
    if (!chosen.length) throw new ActionError("اختر نموذجاً واحداً على الأقل.");
    check(await supabase.from("portal_links").update({ forms: chosen }).eq("active", true));
  });
}

/** The forms of the permanent QR stickers: a whole project (apartmentId null) or one apartment. */
export async function setQrFormsAction(projectId: string, apartmentId: string | null, forms: PortalForm[]): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const chosen = cleanForms(forms);
    if (!chosen.length) throw new ActionError("اختر نموذجاً واحداً على الأقل.");
    if (!/^[0-9a-f-]{36}$/i.test(projectId) || (apartmentId && !/^[0-9a-f-]{36}$/i.test(apartmentId))) throw new ActionError("غير معروف.");
    check(await supabase.rpc("set_qr_forms", { p_project: projectId, p_apartment: apartmentId, p_forms: chosen }));
  });
}

/** R1B 10: replace the permanent QR link of ONE apartment (a lost or leaked sticker). Reading the sheets never does this. */
export async function rotateApartmentQrAction(projectId: string, apartmentId: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    if (!/^[0-9a-f-]{36}$/i.test(projectId) || !/^[0-9a-f-]{36}$/i.test(apartmentId)) throw new ActionError("الشقة غير معروفة.");
    check(await supabase.rpc("project_qr", { p_project: projectId, p_rotate: apartmentId }));
  });
}

export async function saveCriterionAction(input: { id?: string; kind: "apartment" | "maintenance"; label: string; sort: number; active: boolean }): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    if (!text(input.label)) throw new ActionError("اكتب نص النقطة.");
    const row = { kind: input.kind, label: text(input.label), sort: input.sort, active: input.active };
    check(input.id ? await supabase.from("feedback_criteria").update(row).eq("id", input.id) : await supabase.from("feedback_criteria").insert(row));
  });
}

export async function deleteCriterionAction(id: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("feedback_criteria").delete().eq("id", id));
  });
}

export async function markFeedbackReadAction(ids: string[]): Promise<ActionResult> {
  return userAction(() => true, async ({ supabase }) => {
    check(await supabase.rpc("mark_feedback_read", { p_ids: ids }));
  });
}

export async function linkFeedbackApartmentAction(id: string, apartmentId: string): Promise<ActionResult> {
  return userAction(() => true, async ({ supabase }) => {
    if (!apartmentId) throw new ActionError("اختر الشقة.");
    check(await supabase.rpc("link_feedback_apartment", { p_id: id, p_apartment: apartmentId }));
  });
}

/** طلب تصميم: new → in progress → done (+ an optional note). The database checks who may. */
export async function setDesignStatusAction(id: string, status: "new" | "in_progress" | "done", notes: string): Promise<ActionResult> {
  return userAction(() => true, async ({ supabase }) => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ActionError("الطلب غير معروف.");
    check(await supabase.rpc("design_set_status", { p_id: id, p_status: status, p_notes: text(notes) || null }));
  });
}
