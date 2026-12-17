import { screenByKey } from "./nav";
import { actionLabel } from "./permissions";
import { GROUPS } from "./nav";

/** Turns raw audit_log rows into short Arabic sentences and field-by-field diffs. */

export const ACTION_LABELS: Record<string, string> = {
  insert: "إنشاء",
  update: "تعديل",
  delete: "حذف",
  revert: "تراجع",
  lock: "قفل",
  unlock: "فتح قفل",
  signout: "تسجيل خروج من الأجهزة",
  password_reset: "تعيين كلمة مرور",
  password_change: "تغيير كلمة المرور",
  resend: "إعادة إرسال",
};

export const TABLE_LABELS: Record<string, string> = {
  tasks: "المهام",
  transfer_lines: "أسطر الحركات",
  ticket_events: "أحداث التذاكر",
  user_prefs: "تفضيلات المستخدم",
  item_groups: "مجموعات المواد",
  admin_messages: "الرسائل",
  users: "المستخدمون",
  roles: "الأدوار",
  departments: "الأقسام",
  reporting_lines: "التسلسل الإداري",
  user_roles: "أدوار المستخدم",
  user_departments: "أقسام المستخدم",
  role_screens: "واجهات الدور",
  user_screens: "واجهات المستخدم",
  permissions: "الصلاحيات",
  role_permissions: "صلاحيات الدور",
  user_permission_overrides: "صلاحيات المستخدم",
  allowed_recipients: "قوائم الاختيار",
  settings: "الإعدادات",
};

const FIELD_LABELS: Record<string, string> = {
  username: "اسم المستخدم",
  full_name: "الاسم",
  phone: "الهاتف",
  role_id: "الدور",
  department_id: "القسم",
  is_active: "الحالة",
  locked_until: "مقفل حتى",
  manager_id: "المدير المباشر",
  user_id: "المستخدم",
  recipient_id: "الشخص",
  context: "القائمة",
  screen_key: "الواجهة",
  visible: "الظهور",
  sort_order: "الترتيب",
  placement: "مكان الظهور",
  permission_key: "الصلاحية",
  granted: "الصلاحية",
  name_ar: "اسم الدور",
  name: "الاسم",
  kind: "النوع",
  value: "القيمة",
  key: "المفتاح",
};

export const SETTING_LABELS: Record<string, string> = {
  sla: "المدد",
  approvals: "الاعتماد",
  notifications: "الإشعارات",
  incidents: "البلاغات",
  features: "الميزات الاختيارية",
  evaluation: "التقييم",
  maintenance: "الصيانة والبوابة",
};

const HIDDEN_FIELDS = new Set([
  "id",
  "created_at",
  "updated_at",
  "created_by",
  "updated_by",
  "failed_login_count",
  "last_login_at",
  "prefs",
  "is_system",
  "sort",
]);

export type Names = {
  users: Record<string, string>;
  roles: Record<string, string>;
  departments: Record<string, string>;
};

export type AuditLike = {
  action: string;
  table_name: string;
  record_id: string | null;
  target_user_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

const KIND_LABELS: Record<string, string> = { admin: "أدمن", manager: "مدير", employee: "موظف" };

export function permLabel(key: string) {
  const [section, action] = key.split(".");
  const g = GROUPS.find((x) => x.key === section);
  return `${actionLabel(action)} · ${g?.label ?? section}`;
}

export function formatValue(field: string, v: unknown, names: Names): string {
  if (v === null || v === undefined || v === "") return "—";
  const s = String(v);
  switch (field) {
    case "placement":
      return s === "more" ? "المزيد" : s === "main" ? "القائمة" : s;
    case "role_id":
      return names.roles[s] ?? "دور محذوف";
    case "department_id":
      return names.departments[s] ?? "قسم محذوف";
    case "manager_id":
    case "user_id":
    case "recipient_id":
      return names.users[s] ?? "مستخدم";
    case "is_active":
      return v ? "نشط" : "موقوف";
    case "visible":
      return v ? "ظاهرة" : "مخفية";
    case "granted":
      return v ? "ممنوحة" : "مسحوبة";
    case "screen_key":
      return screenByKey(s)?.label ?? s;
    case "permission_key":
      return permLabel(s);
    case "context":
      return s === "deliver" ? "عند التسليم" : "عند الإسناد";
    case "kind":
      return KIND_LABELS[s] ?? s;
    case "locked_until":
      return new Date(s).toLocaleString("ar-u-nu-latn", { dateStyle: "short", timeStyle: "short" });
    case "value":
      return typeof v === "object" ? summarizeJson(v) : s;
    default:
      return typeof v === "object" ? JSON.stringify(v) : s;
  }
}

function summarizeJson(v: unknown): string {
  const text = JSON.stringify(v);
  return text.length > 120 ? text.slice(0, 117) + "…" : text;
}

export type Change = { field: string; label: string; before: string; after: string };

export function diffOf(row: AuditLike, names: Names): Change[] {
  const b = row.before ?? {};
  const a = row.after ?? {};
  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  const out: Change[] = [];
  for (const k of keys) {
    if (HIDDEN_FIELDS.has(k)) continue;
    if (row.before && row.after && JSON.stringify(b[k]) === JSON.stringify(a[k])) continue;
    out.push({
      field: k,
      label: FIELD_LABELS[k] ?? k,
      before: row.before ? formatValue(k, b[k], names) : "—",
      after: row.after ? formatValue(k, a[k], names) : "—",
    });
  }
  return out;
}

/** One short sentence: what happened, to whom. */
export function describe(row: AuditLike, names: Names): string {
  const r = (row.after ?? row.before ?? {}) as Record<string, unknown>;
  const who = row.target_user_id ? names.users[row.target_user_id] ?? "مستخدم" : null;
  const role = r.role_id ? names.roles[String(r.role_id)] : null;

  switch (row.action) {
    case "lock":
      return `قفل حساب ${who} بعد محاولات دخول خاطئة متكررة`;
    case "unlock":
      return `فتح قفل حساب ${who}`;
    case "signout":
      return `تسجيل خروج ${who} من كل الأجهزة`;
    case "password_reset":
      return `تعيين كلمة مرور جديدة لـ ${who}`;
    case "password_change":
      return `${who} غيّر كلمة مروره`;
  }

  const verb = ACTION_LABELS[row.action] ?? row.action;
  switch (row.table_name) {
    case "users": {
      if (row.action === "insert") return `إنشاء حساب ${r.full_name}`;
      const changed = diffOf(row, names).map((c) => c.label);
      return `${verb} ${r.full_name}${changed.length ? `: ${changed.join("، ")}` : ""}`;
    }
    case "user_screens":
      return `${verb} واجهة «${formatValue("screen_key", r.screen_key, names)}» لـ ${who}`;
    case "user_permission_overrides":
      return `${verb} صلاحية «${formatValue("permission_key", r.permission_key, names)}» لـ ${who}`;
    case "allowed_recipients":
      return `${verb} ${formatValue("recipient_id", r.recipient_id, names)} في قائمة ${who} ${formatValue("context", r.context, names)}`;
    case "reporting_lines":
      return `${verb} المدير المباشر ${formatValue("manager_id", r.manager_id, names)} لـ ${who}`;
    case "user_roles":
      return `${verb} الدور ${role ?? ""} لـ ${who}`;
    case "user_departments":
      return `${verb} القسم ${formatValue("department_id", r.department_id, names)} لـ ${who}`;
    case "role_screens":
      return `${verb} واجهة «${formatValue("screen_key", r.screen_key, names)}» في دور ${role}`;
    case "role_permissions":
      return `${verb} صلاحية «${formatValue("permission_key", r.permission_key, names)}» في دور ${role}`;
    case "roles":
      return `${verb} الدور ${r.name_ar}`;
    case "departments":
      return `${verb} القسم ${r.name}`;
    case "settings":
      return `${verb} الإعدادات: ${SETTING_LABELS[String(r.key)] ?? r.key}`;
    case "permissions":
      return `${verb} صلاحية ${r.key}`;
    default:
      return `${verb} في ${TABLE_LABELS[row.table_name] ?? row.table_name}`;
  }
}
