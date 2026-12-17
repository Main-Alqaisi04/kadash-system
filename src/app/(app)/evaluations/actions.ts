"use server";

import { ActionError, adminAction, check, userAction, type ActionResult } from "@/lib/actions";

/** Evaluation actions (Phase 7). The database functions are the real guard (RLS, locks and checks). */

export type TemplateInput = {
  id?: string;
  name: string;
  scale: "0-10" | "stars5";
  greenMin: number;
  yellowMin: number;
  criteria: { label: string; weight: number; stage: "1" | "2" | "both" }[];
};

export async function saveTemplateAction(input: TemplateInput): Promise<ActionResult<{ id: string }>> {
  return adminAction(async ({ supabase }) => {
    const name = input.name.trim();
    if (name.length < 2) throw new ActionError("اكتب اسم الفورم.");
    if (!(input.greenMin > input.yellowMin && input.yellowMin >= 0 && input.greenMin <= 100)) throw new ActionError("حدّ الأخضر يجب أن يكون أكبر من حدّ الأصفر (نسبة مئوية).");
    const rows = input.criteria.map((c) => ({ label: c.label.trim(), weight: Number(c.weight), stage: c.stage })).filter((c) => c.label);
    if (!rows.length) throw new ActionError("أضف بنداً واحداً على الأقل.");
    if (rows.some((c) => !(c.weight > 0))) throw new ActionError("وزن كل بند يجب أن يكون أكبر من صفر.");
    if (!rows.some((c) => c.stage !== "2")) throw new ActionError("المرحلة الأولى تحتاج بنداً واحداً على الأقل.");
    const body = { name, scale: input.scale, color_thresholds: { green_min: input.greenMin, yellow_min: input.yellowMin } };
    let id = input.id;
    if (id) {
      check(await supabase.from("evaluation_templates").update(body).eq("id", id));
      check(await supabase.from("evaluation_criteria").delete().eq("template_id", id));
    } else {
      const res = check(await supabase.from("evaluation_templates").insert(body).select("id").single());
      id = (res.data as { id: string }).id;
    }
    check(await supabase.from("evaluation_criteria").insert(rows.map((c, i) => ({ ...c, template_id: id, sort: i }))));
    return { id: id! };
  });
}

export async function approveTemplateAction(id: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("evaluation_templates").update({ status: "approved" }).eq("id", id));
  });
}

export async function deleteTemplateAction(id: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("evaluation_templates").delete().eq("id", id));
  });
}

export async function copyTemplateAction(id: string): Promise<ActionResult<{ id: string }>> {
  return adminAction(async ({ supabase }) => {
    const res = check(await supabase.rpc("copy_template", { p_id: id }));
    return { id: res.data as string };
  });
}

export async function sendCycleAction(input: { templateId: string; name: string; startsOn: string; endsOn: string; mode: string; include: string[]; exclude: string[]; shortName?: string }): Promise<ActionResult<{ count: number }>> {
  return adminAction(async ({ supabase }) => {
    if (!input.name.trim()) throw new ActionError("اكتب اسم الدورة.");
    if (!input.startsOn || !input.endsOn || input.endsOn < input.startsOn) throw new ActionError("تاريخ النهاية يجب أن يكون بعد البداية.");
    if (input.mode === "custom" && !input.include.length) throw new ActionError("اختر شخصاً واحداً على الأقل.");
    const res = check(
      await supabase.rpc("send_cycle", {
        p_template: input.templateId, p_name: input.name, p_starts: input.startsOn, p_ends: input.endsOn,
        p_mode: input.mode, p_include: input.include, p_exclude: input.exclude,
      }),
    );
    const short = input.shortName?.trim().slice(0, 12);
    const id = (res.data as { id?: string; cycle_id?: string })?.id ?? (res.data as { cycle_id?: string })?.cycle_id;
    if (short) {
      const q = supabase.from("evaluation_cycles").update({ short_name: short });
      await (id ? q.eq("id", id) : q.eq("name", input.name.trim()).eq("template_id", input.templateId));
    }
    return { count: (res.data as { count: number }).count };
  });
}

export async function closeCycleAction(id: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    check(await supabase.rpc("close_cycle", { p_id: id }));
  });
}

export async function submitStageAction(evaluationId: string, scores: Record<string, number>, comment: string): Promise<ActionResult<{ status: string }>> {
  return userAction(
    () => true,
    async ({ supabase }) => {
      const res = check(await supabase.rpc("submit_stage", { p_eval: evaluationId, p_scores: scores, p_comment: comment.trim() || null }));
      return { status: (res.data as { status: string }).status };
    },
  );
}
