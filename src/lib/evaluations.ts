import type { StatusTone } from "@/components/common/status-badge";

/** Shared (client + server) helpers for the mutual evaluation (Phase 7). */

export type Scale = "0-10" | "stars5";
export type Thresholds = { green_min: number; yellow_min: number };
export type StageKey = "self_1" | "manager_1" | "self_2" | "manager_2";
export type EvalStatus = StageKey | "done";
export type EvalColor = "green" | "yellow" | "red";

export const STAGE_ORDER: StageKey[] = ["self_1", "manager_1", "self_2", "manager_2"];
export const STAGE_LABEL: Record<StageKey, string> = {
  self_1: "التقييم الذاتي ١",
  manager_1: "تقييم المدير ١",
  self_2: "التقييم الذاتي ٢",
  manager_2: "التقييم النهائي للمدير",
};
export const EVAL_STATUS_UI: Record<EvalStatus, { label: string; tone: StatusTone }> = {
  self_1: { label: "بانتظار التقييم الذاتي", tone: "info" },
  manager_1: { label: "بانتظار المدير", tone: "warning" },
  self_2: { label: "بانتظار التقييم الذاتي ٢", tone: "info" },
  manager_2: { label: "بانتظار التقييم النهائي", tone: "warning" },
  done: { label: "مكتمل", tone: "success" },
};
export const COLOR_TONE: Record<EvalColor, StatusTone> = { green: "success", yellow: "warning", red: "danger" };
export const COLOR_LABEL: Record<EvalColor, string> = { green: "ممتاز", yellow: "مقبول", red: "ضعيف" };
export const AUDIENCE_LABEL: Record<string, string> = { all_employees: "كل الموظفين", all_managers: "كل المدراء", everyone: "الجميع", custom: "أشخاص محددون" };

export const scaleMax = (s: Scale) => (s === "stars5" ? 5 : 10);

/** Same rule as the database function `_eval_color`: percent of the scale against the two limits. */
export function colorOf(score: number, scale: Scale, thr: Thresholds): EvalColor {
  const pct = (score / scaleMax(scale)) * 100;
  return pct >= thr.green_min ? "green" : pct >= thr.yellow_min ? "yellow" : "red";
}

export const scoreText = (n: number | null | undefined, scale: Scale) => (n == null ? "—" : `${Math.round(Number(n) * 100) / 100} / ${scaleMax(scale)}`);

/** The criteria that count in a stage (round 1 = self_1/manager_1, round 2 = self_2/manager_2). */
export const roundOf = (stage: StageKey) => (stage === "self_1" || stage === "manager_1" ? "1" : "2");
export const inRound = (criterionStage: "1" | "2" | "both", round: "1" | "2") => criterionStage === "both" || criterionStage === round;
