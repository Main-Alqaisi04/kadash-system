import "server-only";
import { createClient } from "@/lib/supabase/server";
import { colorOf, STAGE_ORDER, type EvalColor, type EvalStatus, type Scale, type StageKey, type Thresholds } from "@/lib/evaluations";

/** Mutual evaluation (Phase 7). Everything runs as the signed-in user: RLS decides who sees which evaluation. */

export type Criterion = { id: string; label: string; weight: number; stage: "1" | "2" | "both"; sort: number };
export type Template = {
  id: string;
  name: string;
  scale: Scale;
  thresholds: Thresholds;
  status: "draft" | "approved";
  criteria: Criterion[];
};
export type StageRow = { stage: StageKey; scores: Record<string, number>; comment: string | null; score: number; color: EvalColor; submittedAt: string; byName: string | null };
export type EvaluationRow = {
  id: string;
  cycleId: string;
  cycleName: string;
  cycleStatus: "open" | "closed";
  startsOn: string;
  endsOn: string;
  scale: Scale;
  thresholds: Thresholds;
  templateId: string;
  employeeId: string;
  employeeName: string;
  evaluatorId: string | null;
  evaluatorName: string | null;
  status: EvalStatus;
  finalScore: number | null;
  finalColor: EvalColor | null;
  stages: StageRow[];
  /** cycle is open, its end date passed and the person is not done (red) */
  late: boolean;
};

type TplDb = {
  id: string; name: string; scale: Scale; color_thresholds: Thresholds; status: "draft" | "approved";
  evaluation_criteria: { id: string; label: string; weight: number; stage: "1" | "2" | "both"; sort: number }[];
};
const toTemplate = (t: TplDb): Template => ({
  id: t.id, name: t.name, scale: t.scale, thresholds: t.color_thresholds, status: t.status,
  criteria: [...t.evaluation_criteria].map((c) => ({ ...c, weight: Number(c.weight) })).sort((a, b) => a.sort - b.sort),
});
const TPL_SELECT = "id, name, scale, color_thresholds, status, evaluation_criteria(id, label, weight, stage, sort)";

export async function listTemplates(): Promise<Template[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("evaluation_templates").select(TPL_SELECT).order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as TplDb[]).map(toTemplate);
}

type EvDb = {
  id: string; cycle_id: string; employee_id: string; evaluator_id: string | null; status: EvalStatus; final_score: number | null; final_color: EvalColor | null;
  evaluation_cycles: { name: string; starts_on: string; ends_on: string; status: "open" | "closed"; template_id: string; evaluation_templates: { scale: Scale; color_thresholds: Thresholds } };
  employee: { full_name: string } | null;
  evaluator: { full_name: string } | null;
  evaluation_stages: { stage: StageKey; scores: Record<string, number>; comment: string | null; computed_score: number; submitted_at: string; users: { full_name: string } | null }[];
};
const EV_SELECT =
  "id, cycle_id, employee_id, evaluator_id, status, final_score, final_color, evaluation_cycles(name, starts_on, ends_on, status, template_id, evaluation_templates(scale, color_thresholds)), employee:users!evaluations_employee_id_fkey(full_name), evaluator:users!evaluations_evaluator_id_fkey(full_name), evaluation_stages(stage, scores, comment, computed_score, submitted_at, users(full_name))";

const today = () => new Date().toISOString().slice(0, 10);

function toEval(r: EvDb): EvaluationRow {
  const c = r.evaluation_cycles;
  const scale = c.evaluation_templates.scale;
  const thr = c.evaluation_templates.color_thresholds;
  const stages = [...r.evaluation_stages]
    .sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage))
    .map((s) => ({ stage: s.stage, scores: s.scores, comment: s.comment, score: Number(s.computed_score), color: colorOf(Number(s.computed_score), scale, thr), submittedAt: s.submitted_at, byName: s.users?.full_name ?? null }));
  return {
    id: r.id, cycleId: r.cycle_id, cycleName: c.name, cycleStatus: c.status, startsOn: c.starts_on, endsOn: c.ends_on, scale, thresholds: thr, templateId: c.template_id,
    employeeId: r.employee_id, employeeName: r.employee?.full_name ?? "—", evaluatorId: r.evaluator_id, evaluatorName: r.evaluator?.full_name ?? null,
    status: r.status, finalScore: r.final_score == null ? null : Number(r.final_score), finalColor: r.final_color, stages,
    late: r.status !== "done" && c.status === "open" && c.ends_on < today(),
  };
}

export async function listEvaluations(filter: { employeeId?: string; cycleId?: string; notEmployeeId?: string } = {}): Promise<EvaluationRow[]> {
  const supabase = await createClient();
  let q = supabase.from("evaluations").select(EV_SELECT).order("created_at", { ascending: false }).limit(500);
  if (filter.employeeId) q = q.eq("employee_id", filter.employeeId);
  if (filter.notEmployeeId) q = q.neq("employee_id", filter.notEmployeeId);
  if (filter.cycleId) q = q.eq("cycle_id", filter.cycleId);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as unknown as EvDb[]).map(toEval);
}

export async function getEvaluation(id: string): Promise<{ ev: EvaluationRow; template: Template } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("evaluations").select(EV_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const ev = toEval(data as unknown as EvDb);
  const { data: t } = await supabase.from("evaluation_templates").select(TPL_SELECT).eq("id", ev.templateId).maybeSingle();
  if (!t) return null;
  return { ev, template: toTemplate(t as unknown as TplDb) };
}

export type CycleRow = { id: string; name: string; startsOn: string; endsOn: string; status: "open" | "closed"; total: number; done: number; /** people who already submitted their part (any stage) */ started: number; late: number; templateName: string; audience: string; shortName: string | null };

export async function listCycles(archived = false): Promise<CycleRow[]> {
  const supabase = await createClient();
  const base = supabase
    .from("evaluation_cycles")
    .select("id, name, starts_on, ends_on, status, audience, created_at, evaluation_templates(name), evaluations(status), short_name");
  const { data, error } = await (archived ? base.not("hidden_at", "is", null) : base.is("hidden_at", null)).order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  type Db = { id: string; name: string; starts_on: string; ends_on: string; status: "open" | "closed"; audience: { mode?: string }; evaluation_templates: { name: string } | null; evaluations: { status: EvalStatus }[]; short_name?: string | null };
  return ((data ?? []) as unknown as Db[]).map((c) => {
    const done = c.evaluations.filter((e) => e.status === "done").length;
    const started = c.evaluations.filter((e) => e.status !== "self_1").length;
    return {
      id: c.id, name: c.name, startsOn: c.starts_on, endsOn: c.ends_on, status: c.status, total: c.evaluations.length, done, started, shortName: c.short_name ?? null,
      late: c.status === "open" && c.ends_on < today() ? c.evaluations.length - done : 0,
      templateName: c.evaluation_templates?.name ?? "—", audience: c.audience?.mode ?? "",
    };
  });
}

export type Person = { id: string; name: string; role: string; kind: "admin" | "manager" | "employee" };
export async function listPeople(): Promise<Person[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("users").select("id, full_name, roles(name_ar, kind)").eq("is_active", true).order("full_name");
  return ((data ?? []) as unknown as { id: string; full_name: string; roles: { name_ar: string; kind: Person["kind"] } | null }[]).map((u) => ({ id: u.id, name: u.full_name, role: u.roles?.name_ar ?? "", kind: u.roles?.kind ?? "employee" }));
}

export async function cycleDefaults(): Promise<{ days: number }> {
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("value").eq("key", "evaluation").maybeSingle();
  const k = (data?.value as { default_cycle?: string } | null)?.default_cycle ?? "quarterly";
  return { days: k === "annual" ? 365 : k === "semiannual" ? 182 : 91 };
}
