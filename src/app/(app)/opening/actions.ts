"use server";

import { ActionError, adminAction, check, type ActionResult } from "@/lib/actions";
import type { OpeningPayload } from "@/lib/import/validate";

/** Was this exact file imported already (and not reversed)? */
export async function checkHashAction(hash: string): Promise<ActionResult<{ importedAt: string } | null>> {
  return adminAction(async ({ supabase }) => {
    const { data } = check(
      await supabase.from("opening_imports").select("created_at").eq("file_hash", hash).is("reversed_at", null).maybeSingle(),
    );
    return data ? { importedAt: data.created_at as string } : null;
  });
}

export async function createProjectQuickAction(name: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const n = String(name ?? "").trim();
    if (!n) throw new ActionError("اسم المشروع فارغ");
    check(await supabase.from("projects").insert({ name: n }));
  });
}

export async function createContractorAction(name: string, projectId: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const n = String(name ?? "").trim();
    if (n.length < 2) throw new ActionError("اكتب اسم المقاول");
    check(await supabase.from("external_parties").insert({ name: n, kind: "contractor", project_id: projectId }));
  });
}

export type ImportResult = { import_id: string; items_created: number; holders: number; lines: number };

export async function importOpeningAction(payload: OpeningPayload): Promise<ActionResult<ImportResult>> {
  return adminAction(async ({ supabase }) => {
    if (!payload?.lines?.length) throw new ActionError("لا توجد صفوف صالحة للاستيراد");
    if (!/^[0-9a-f]{64}$/.test(payload.file_hash)) throw new ActionError("بصمة الملف غير صالحة");
    const { data } = check(await supabase.rpc("import_opening", { p: payload }));
    return data as ImportResult;
  });
}

export async function reverseOpeningAction(id: string, reason: string): Promise<ActionResult<number>> {
  return adminAction(async ({ supabase }) => {
    const { data } = check(await supabase.rpc("reverse_opening", { p_import: id, p_reason: reason }));
    return data as number;
  });
}

/** After an import: the type / group the admin chose for the items that import created. */
export async function setImportClassAction(importId: string, itemClass: "tool" | "consumable", groupId: string | null): Promise<ActionResult<number>> {
  return adminAction(async ({ supabase }) => {
    if (!["tool", "consumable"].includes(itemClass)) throw new ActionError("نوع غير صالح");
    const { data } = check(await supabase.rpc("set_import_class", { p_import: importId, p_class: itemClass, p_group: groupId }));
    return data as number;
  });
}
