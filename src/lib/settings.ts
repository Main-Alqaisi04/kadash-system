/** Admin settings (table `settings`, one JSON value per key). Defaults live in 0003_reference_data.sql. */

export const SLA_OPS = [
  { key: "handover", label: "تسليم/استلام بين طرفين" },
  { key: "custody_open", label: "عهدة مفتوحة" },
  { key: "material_request", label: "طلب مواد بانتظار الاعتماد" },
  { key: "maintenance", label: "تذكرة صيانة (الاستجابة المستهدفة)" },
  { key: "approval", label: "اعتماد" },
  { key: "incident", label: "بلاغ مفتوح" },
  { key: "evaluation", label: "تقييم" },
] as const;
export type SlaKey = (typeof SLA_OPS)[number]["key"];
export type SlaSetting = Record<SlaKey, { warn: number; late: number }>;

export const APPROVAL_OPS = [
  { key: "transfer", label: "تسليم واستلام المواد" },
  { key: "return", label: "إرجاع الفائض" },
  { key: "material_request", label: "إغلاق طلب المواد" },
  { key: "incident", label: "إغلاق البلاغ" },
  { key: "maintenance", label: "إغلاق تذكرة الصيانة" },
  { key: "correction", label: "تصحيح العهدة" },
] as const;
export type ApproverKind = "admin" | "manager" | "role";
export type ApprovalRule = { required: boolean; approver: ApproverKind; role_key: string | null };
export type ApprovalsSetting = {
  ops: Record<(typeof APPROVAL_OPS)[number]["key"], ApprovalRule>;
  material_requests: { green_auto: boolean; approver: ApproverKind; role_key: string | null };
};

export type NotificationsSetting = { quiet_from: string; quiet_to: string; urgent_overrides: boolean };
export type IncidentsSetting = { photo_required: boolean };
/** V2 B3: block a delivery above the recorded balance (default OFF: only a yellow warning, balance may go negative). */
export type CustodySetting = { block_over_balance: boolean };
export type FeaturesSetting = {
  prices: boolean;
  ai: { enabled: boolean; provider: string; monthly_limit: number | null; summarize_feedback: boolean };
};
export const CYCLES = [
  { key: "monthly", label: "شهري" },
  { key: "quarterly", label: "ربع سنوي" },
  { key: "semiannual", label: "نصف سنوي" },
  { key: "annual", label: "سنوي" },
] as const;
export type EvaluationSetting = { default_cycle: (typeof CYCLES)[number]["key"] };
export type MaintenanceSetting = { problem_types: string[]; portal_daily_limit: number };

/** Printed on documents (PDF headers). Typed by the admin, never hardcoded (decision 64). */
export type CompanySetting = { name_ar: string; name_en: string };

export type AllSettings = {
  company: CompanySetting;
  sla: SlaSetting;
  approvals: ApprovalsSetting;
  notifications: NotificationsSetting;
  incidents: IncidentsSetting;
  custody: CustodySetting;
  features: FeaturesSetting;
  evaluation: EvaluationSetting;
  maintenance: MaintenanceSetting;
};
export type SettingKey = keyof AllSettings;

export const AI_PROVIDERS = [
  { key: "anthropic", label: "Anthropic (Claude)" },
  { key: "openai", label: "OpenAI" },
] as const;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const isInt = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
const APPROVERS: ApproverKind[] = ["admin", "manager", "role"];

/** Returns an Arabic error, or null when the value is valid. Runs on the server before saving. */
export function validateSetting(key: SettingKey, v: unknown): string | null {
  const o = v as Record<string, unknown>;
  if (!o || typeof o !== "object") return "قيمة غير صالحة";
  switch (key) {
    case "company":
      if (typeof o.name_ar !== "string" || typeof o.name_en !== "string") return "قيمة غير صالحة";
      if (o.name_ar.length > 120 || o.name_en.length > 120) return "الاسم طويل جداً";
      return null;
    case "sla":
      for (const op of SLA_OPS) {
        const r = o[op.key] as { warn: unknown; late: unknown } | undefined;
        if (!r || !isInt(r.warn, 1, 8760) || !isInt(r.late, 1, 8760))
          return `اكتب عدد ساعات صحيح لـ «${op.label}»`;
        if ((r.warn as number) >= (r.late as number)) return `في «${op.label}» يجب أن يكون التنبيه قبل التأخير`;
      }
      return null;
    case "approvals": {
      const a = v as ApprovalsSetting;
      for (const op of APPROVAL_OPS) {
        const r = a.ops?.[op.key];
        if (!r || typeof r.required !== "boolean" || !APPROVERS.includes(r.approver)) return "قيمة غير صالحة";
        if (r.approver === "role" && !r.role_key) return `اختر الدور الذي يعتمد «${op.label}»`;
      }
      const m = a.material_requests;
      if (!m || typeof m.green_auto !== "boolean" || !APPROVERS.includes(m.approver)) return "قيمة غير صالحة";
      if (m.approver === "role" && !m.role_key) return "اختر الدور الذي يعتمد طلبات المواد";
      return null;
    }
    case "notifications":
      if (!HHMM.test(String(o.quiet_from)) || !HHMM.test(String(o.quiet_to))) return "اكتب الوقت بصيغة 22:00";
      if (typeof o.urgent_overrides !== "boolean") return "قيمة غير صالحة";
      return null;
    case "custody":
      return typeof o.block_over_balance === "boolean" ? null : "قيمة غير صالحة";
    case "incidents":
      return typeof o.photo_required === "boolean" ? null : "قيمة غير صالحة";
    case "features": {
      const f = v as FeaturesSetting;
      if (typeof f.prices !== "boolean" || !f.ai || typeof f.ai.enabled !== "boolean") return "قيمة غير صالحة";
      if (!AI_PROVIDERS.some((p) => p.key === f.ai.provider)) return "اختر المزوّد";
      if (f.ai.monthly_limit !== null && !isInt(f.ai.monthly_limit, 1, 1_000_000)) return "حد الإنفاق رقم صحيح أو فارغ";
      return null;
    }
    case "evaluation":
      return CYCLES.some((c) => c.key === o.default_cycle) ? null : "اختر مدة الدورة";
    case "maintenance": {
      const m = v as MaintenanceSetting;
      const types = (m.problem_types ?? []).map((t) => String(t).trim());
      if (!types.length) return "أضف نوع عطل واحد على الأقل";
      if (types.some((t) => !t)) return "اسم نوع العطل لا يكون فارغاً";
      if (new Set(types).size !== types.length) return "يوجد نوع عطل مكرر";
      if (!isInt(m.portal_daily_limit, 1, 100)) return "الحد اليومي رقم بين 1 و100";
      return null;
    }
  }
}
