"use server";

import { createHash, randomBytes } from "node:crypto";
import { ActionError, adminAction, check, userAction, type ActionResult } from "@/lib/actions";

/** Customer portal administration (Phase 11). */

const text = (v: unknown) => String(v ?? "").trim();

/** New public link: the old one stops at once. The token is shown once (only its hash is stored). */
export async function generatePortalLinkAction(): Promise<ActionResult<{ token: string }>> {
  return adminAction(async ({ supabase }) => {
    const token = randomBytes(24).toString("base64url");
    check(await supabase.from("portal_links").update({ active: false, revoked_at: new Date().toISOString() }).eq("active", true));
    check(await supabase.from("portal_links").insert({ token_hash: createHash("sha256").update(token).digest("hex"), active: true }));
    return { token };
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
