"use client";

import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { DepartmentRow, RoleRow } from "@/lib/data/admin";
import type { PartyRow, VehicleRow, WarehouseRow } from "@/lib/data/projects";
import {
  AI_PROVIDERS,
  APPROVAL_OPS,
  CYCLES,
  SLA_OPS,
  type AllSettings,
  type ApprovalRule,
  type ApproverKind,
  type SettingKey,
} from "@/lib/settings";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import {
  addDepartmentAction,
  deleteDepartmentAction,
  renameDepartmentAction,
  saveSettingAction,
} from "./actions";
import { IdentityTab } from "./identity-tab";
import { SecurityTab, type SecurityInfo } from "./security-tab";
import { LabelsTab } from "./labels-tab";
import { MenusTab, type MenuRole, type MenuUser } from "./menus-tab";
import { CompanyTab, PartiesTab, WarehousesTab } from "./structure-tabs";

const TABS: [string, string][] = [
  ["company", "عام"],
  ["identity", "الهوية"],
  ["security", "الأمان"],
  ["sla", "المدد"],
  ["approvals", "الاعتماد"],
  ["notifications", "الإشعارات"],
  ["incidents", "البلاغات"],
  ["custody", "العهدة"],
  ["features", "الميزات الاختيارية"],
  ["evaluation", "التقييم"],
  ["maintenance", "الصيانة والبوابة"],
  ["departments", "الأقسام"],
  ["warehouses", "المستودعات والمركبات"],
  ["parties", "الجهات الخارجية"],
  ["menus", "القوائم"],
  ["labels", "التسميات"],
];

/** One line per tab: what it does and which screens it affects (V2 A6). */
const TAB_HELP: Record<string, string> = {
  security: "قفل حسابات الأدمن بعد المحاولات الخاطئة، ورمز على البريد عند الدخول من جهاز جديد (مطفأ حتى تضبط خدمة البريد).",
  identity: "اسم النظام وشعاره. يظهران في صفحة الدخول والرأس وعنوان التبويب وأيقونة التطبيق وبوابة الزبون وملفات PDF.",
  company: "اسم الشركة الذي يظهر في رأس ملفات PDF وفي بوابة الزبون.",
  sla: "المدد التي تتحول بعدها المهام من جديد إلى معلق (أصفر) ثم متأخر (أحمر). تؤثر على شاشتي واللوحة والتنبيهات.",
  approvals: "العمليات التي تحتاج اعتماداً قبل الإغلاق ومن يعتمدها. تؤثر على طلبات المواد وإغلاق البلاغات والصيانة وشاشة فريقي.",
  notifications: "ساعات الهدوء وسلوك الإشعارات العاجلة على الجوال. تؤثر على الجرس وإشعارات الدفع.",
  custody: "هل يُمنع تسليم كمية أكبر من الرصيد المسجّل؟ تؤثر على التسليم والاستلام والأرصدة.",
  incidents: "قواعد البلاغ السريع، مثل إلزام الصورة. تؤثر على شاشة بلاغ سريع وقائمة البلاغات.",
  features: "تشغيل الميزات الاختيارية (أسعار المواد والذكاء الاصطناعي). النظام يعمل كاملاً وهي مطفأة.",
  evaluation: "دورة التقييم الافتراضية. تؤثر على بناء الفورمات وإرسال دورات التقييم.",
  maintenance: "أنواع الأعطال وحماية رابط الزبون. تؤثر على بوابة الزبون ووارد التذاكر.",
  departments: "أقسام الشركة. تظهر في ملف كل مستخدم وفي الفلاتر.",
  warehouses: "المستودعات والمركبات وأمناؤها وسائقوها. تؤثر على الاستلام والتسليم والعهدة.",
  parties: "الموردون والمقاولون الذين تتعامل معهم الشركة. تؤثر على التسليم والاستلام من الجهات الخارجية.",
  menus: "ما يظهر في القائمة الجانبية والشريط السفلي و«المزيد» لكل دور ولكل مستخدم ولقائمتك أنت.",
  labels: "غيّر أسماء الشاشات والقوائم وبطاقات اللوحة. الاسم الافتراضي يبقى محفوظاً لتستعيده.",
};

type Dept = DepartmentRow & { used: boolean };

export function SettingsTabs({
  initialTab,
  settings,
  roles,
  departments,
  aiKeySet,
  structure,
  labels,
  menus,
  brand,
  security,
}: {
  security: SecurityInfo;
  initialTab: string;
  settings: AllSettings;
  roles: RoleRow[];
  departments: Dept[];
  aiKeySet: boolean;
  structure: {
    warehouses: WarehouseRow[];
    vehicles: VehicleRow[];
    parties: PartyRow[];
    projects: { id: string; name: string }[];
    people: { id: string; name: string; roleKeys: string[] }[];
  };
  labels: Record<string, string>;
  brand: { name: string; logoUrl: string | null };
  menus: { roles: MenuRole[]; users: MenuUser[]; roleScreens: React.ComponentProps<typeof MenusTab>["roleScreens"]; userScreens: React.ComponentProps<typeof MenusTab>["userScreens"]; meId: string };
}) {
  const [tab, setTab] = useState(TABS.some(([k]) => k === initialTab) ? initialTab : "company");
  function changeTab(t: string) {
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  }
  return (
    <Tabs value={tab} onValueChange={changeTab} className="gap-4">
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <TabsList className="w-max">
          {TABS.map(([k, l]) => (
            <TabsTrigger key={k} value={k} className="px-3">
              {l}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <p className="text-[15px] text-muted-foreground" data-testid="tab-help">{TAB_HELP[tab]}</p>
      <TabsContent value="identity">
        <IdentityTab name={brand.name} logoUrl={brand.logoUrl} />
      </TabsContent>
      <TabsContent value="security">
        <SecurityTab info={security} />
      </TabsContent>
      <TabsContent value="company">
        <CompanyTab initial={settings.company} />
      </TabsContent>
      <TabsContent value="warehouses">
        <WarehousesTab warehouses={structure.warehouses} vehicles={structure.vehicles} people={structure.people} projects={structure.projects.map((p) => ({ id: p.id, name: p.name }))} />
      </TabsContent>
      <TabsContent value="parties">
        <PartiesTab parties={structure.parties} projects={structure.projects} />
      </TabsContent>
      <TabsContent value="sla">
        <SlaTab initial={settings.sla} />
      </TabsContent>
      <TabsContent value="approvals">
        <ApprovalsTab initial={settings.approvals} roles={roles} />
      </TabsContent>
      <TabsContent value="notifications">
        <NotificationsTab initial={settings.notifications} />
      </TabsContent>
      <TabsContent value="custody">
        <CustodyTab initial={settings.custody ?? { block_over_balance: false }} />
      </TabsContent>
      <TabsContent value="incidents">
        <IncidentsTab initial={settings.incidents} />
      </TabsContent>
      <TabsContent value="features">
        <FeaturesTab initial={settings.features} aiKeySet={aiKeySet} />
      </TabsContent>
      <TabsContent value="evaluation">
        <EvaluationTab initial={settings.evaluation} />
      </TabsContent>
      <TabsContent value="maintenance">
        <MaintenanceTab initial={settings.maintenance} />
      </TabsContent>
      <TabsContent value="departments">
        <DepartmentsTab departments={departments} />
      </TabsContent>
      <TabsContent value="menus">
        <MenusTab {...menus} />
      </TabsContent>
      <TabsContent value="labels">
        <LabelsTab initial={labels} />
      </TabsContent>
    </Tabs>
  );
}

// ---------------------------------------------------------------------------

function SaveBar<K extends SettingKey>({ k, value, label }: { k: K; value: AllSettings[K]; label: string }) {
  const [pending, run] = useAction();
  return (
    <Button disabled={pending} className="max-md:w-full" onClick={() => run(() => saveSettingAction(k, value), `تم حفظ ${label} ✓`)}>
      {pending ? "جارٍ الحفظ…" : "حفظ"}
    </Button>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = label.replace(/\s/g, "-");
  return (
    <div className="flex min-h-14 items-center gap-3 rounded-md border px-3 py-2">
      <label htmlFor={id} className="flex-1 cursor-pointer">
        <span className="block text-base">{label}</span>
        {hint && <span className="block text-[13px] text-muted-foreground">{hint}</span>}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function Hours({ id, value, onChange, label }: { id: string; value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="block text-sm leading-snug text-muted-foreground">
        {label}
      </Label>
      <div className="flex items-stretch gap-2">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          dir="ltr"
          lang="en"
          className="qty min-w-0 flex-1 text-center"
          value={Number.isFinite(value) ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? NaN : Math.round(Number(e.target.value)))}
        />
        <span className="flex w-12 shrink-0 items-center justify-center rounded-md bg-muted text-sm text-muted-foreground">ساعة</span>
      </div>
    </div>
  );
}

function SlaTab({ initial }: { initial: AllSettings["sla"] }) {
  const [v, setV] = useState(initial);
  const set = (k: keyof typeof v, f: "warn" | "late", n: number) => setV((s) => ({ ...s, [k]: { ...s[k], [f]: n } }));
  return (
    <Card>
      <CardHeader>
        <CardTitle>مدد التعليق</CardTitle>
        <p className="text-sm text-muted-foreground">بعد مدة التنبيه تصير العملية صفراء، وبعد مدة التأخير تصير حمراء ويصل تنبيه.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {SLA_OPS.map((op) => (
          <div key={op.key} className="grid gap-3 rounded-md border p-3 md:grid-cols-[minmax(0,1fr)_12rem_12rem] md:items-end">
            <p className="font-medium md:pb-2">{op.label}</p>
            <Hours id={`${op.key}-warn`} label="● تنبيه (أصفر) بعد" value={v[op.key].warn} onChange={(n) => set(op.key, "warn", n)} />
            <Hours id={`${op.key}-late`} label="● متأخر (أحمر) بعد" value={v[op.key].late} onChange={(n) => set(op.key, "late", n)} />
          </div>
        ))}
        <SaveBar k="sla" value={v} label="المدد" />
      </CardContent>
    </Card>
  );
}

function ApproverPicker({
  rule,
  onChange,
  roles,
}: {
  rule: { approver: ApproverKind; role_key: string | null };
  onChange: (r: { approver: ApproverKind; role_key: string | null }) => void;
  roles: RoleRow[];
}) {
  const value = rule.approver === "role" ? `role:${rule.role_key ?? ""}` : rule.approver;
  return (
    <Select
      value={value}
      onValueChange={(x) =>
        onChange(x.startsWith("role:") ? { approver: "role", role_key: x.slice(5) } : { approver: x as ApproverKind, role_key: null })
      }
    >
      <SelectTrigger className="w-full md:w-56" aria-label="من يعتمد">
        <SelectValue placeholder="من يعتمد" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="admin">الأدمن</SelectItem>
        <SelectItem value="manager">المدير المباشر</SelectItem>
        {roles.map((r) => (
          <SelectItem key={r.id} value={`role:${r.key}`}>
            {r.name_ar}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ApprovalsTab({ initial, roles }: { initial: AllSettings["approvals"]; roles: RoleRow[] }) {
  const [v, setV] = useState(initial);
  const setOp = (k: keyof typeof v.ops, patch: Partial<ApprovalRule>) =>
    setV((s) => ({ ...s, ops: { ...s.ops, [k]: { ...s.ops[k], ...patch } } }));
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>الاعتماد الإجباري قبل الإغلاق</CardTitle>
          <p className="text-sm text-muted-foreground">العمليات المفعّلة لا تنتقل إلى History إلا بعد اعتمادها.</p>
        </CardHeader>
        <CardContent className="space-y-2">
          {APPROVAL_OPS.map((op) => {
            const r = v.ops[op.key];
            return (
              <div key={op.key} className="flex flex-wrap items-center gap-3 rounded-md border p-3">
                <label className="flex min-w-48 flex-1 cursor-pointer items-center gap-3">
                  <Switch checked={r.required} onCheckedChange={(x) => setOp(op.key, { required: x })} />
                  <span className="text-base">{op.label}</span>
                </label>
                <div className={cn("w-full md:w-auto", !r.required && "opacity-50")}>
                  <ApproverPicker rule={r} roles={roles} onChange={(x) => setOp(op.key, x)} />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>طلبات المواد</CardTitle>
          <p className="text-sm text-muted-foreground">اللون يُحسب من ضوابط الهدر (المرحلة 5).</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <SwitchRow
            label="الطلبات الخضراء تمر بدون اعتماد"
            checked={v.material_requests.green_auto}
            onChange={(x) => setV((s) => ({ ...s, material_requests: { ...s.material_requests, green_auto: x } }))}
          />
          <div className="flex flex-wrap items-center gap-3 rounded-md border p-3">
            <span className="flex-1 text-base">الطلبات الصفراء والحمراء يعتمدها</span>
            <ApproverPicker
              rule={v.material_requests}
              roles={roles}
              onChange={(x) => setV((s) => ({ ...s, material_requests: { ...s.material_requests, ...x } }))}
            />
          </div>
          <SaveBar k="approvals" value={v} label="إعدادات الاعتماد" />
        </CardContent>
      </Card>
    </div>
  );
}

function NotificationsTab({ initial }: { initial: AllSettings["notifications"] }) {
  const [v, setV] = useState(initial);
  return (
    <Card>
      <CardHeader>
        <CardTitle>ساعات الهدوء</CardTitle>
        <p className="text-sm text-muted-foreground">لا تصل إشعارات للجوال في هذه الساعات، وتنتظر حتى نهايتها.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:max-w-md">
          <div className="space-y-1">
            <Label htmlFor="quiet-from" className="text-base">
              من
            </Label>
            <Input id="quiet-from" type="time" dir="ltr" value={v.quiet_from} onChange={(e) => setV({ ...v, quiet_from: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="quiet-to" className="text-base">
              إلى
            </Label>
            <Input id="quiet-to" type="time" dir="ltr" value={v.quiet_to} onChange={(e) => setV({ ...v, quiet_to: e.target.value })} />
          </div>
        </div>
        <SwitchRow
          label="التنبيهات العاجلة تتجاوز ساعات الهدوء"
          hint="تلف، فقدان، نقص، تجاوز أحمر"
          checked={v.urgent_overrides}
          onChange={(x) => setV({ ...v, urgent_overrides: x })}
        />
        <SaveBar k="notifications" value={v} label="إعدادات الإشعارات" />
      </CardContent>
    </Card>
  );
}

function CustodyTab({ initial }: { initial: AllSettings["custody"] }) {
  const [v, setV] = useState(initial);
  return (
    <Card>
      <CardHeader>
        <CardTitle>التسليم والرصيد</CardTitle>
        <p className="text-sm text-muted-foreground">الافتراضي مطفأ: يُسمح بالتسليم مع تحذير أصفر، ويظهر الرصيد السالب بالأحمر في الأرصدة.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <SwitchRow
          label="منع التسليم بأكثر من الرصيد"
          hint="عند التشغيل يرفض النظام أي تسليم أكبر من الرصيد المسجّل"
          checked={v.block_over_balance}
          onChange={(x) => setV({ block_over_balance: x })}
        />
        <SaveBar k="custody" value={v} label="إعدادات العهدة" />
      </CardContent>
    </Card>
  );
}

function IncidentsTab({ initial }: { initial: AllSettings["incidents"] }) {
  const [v, setV] = useState(initial);
  return (
    <Card>
      <CardHeader>
        <CardTitle>البلاغات</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <SwitchRow
          label="صورة بلاغ التلف إلزامية"
          hint="إذا أُطفئ تصبح الصورة اختيارية"
          checked={v.photo_required}
          onChange={(x) => setV({ photo_required: x })}
        />
        <SaveBar k="incidents" value={v} label="إعدادات البلاغات" />
      </CardContent>
    </Card>
  );
}

function FeaturesTab({ initial, aiKeySet }: { initial: AllSettings["features"]; aiKeySet: boolean }) {
  const [v, setV] = useState(initial);
  const setAi = (patch: Partial<typeof v.ai>) => setV((s) => ({ ...s, ai: { ...s.ai, ...patch } }));
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>أسعار المواد</CardTitle>
          <p className="text-sm text-muted-foreground">تظهر الأسعار التقديرية في المواد والتقارير عند التشغيل فقط.</p>
        </CardHeader>
        <CardContent>
          <SwitchRow
            label="إظهار السعر التقديري للمواد"
            hint="عند الإطفاء لا يظهر أي سعر في النظام"
            checked={v.prices}
            onChange={(x) => setV({ ...v, prices: x })}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>الذكاء الاصطناعي</CardTitle>
          <p className="text-sm text-muted-foreground">النظام يعمل كاملاً وهو مطفأ.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <p
            className={cn(
              "flex items-center gap-2 rounded-md border p-3",
              aiKeySet ? "border-success/40 bg-success/10 text-success" : "border-warning/40 bg-warning/10",
            )}
          >
            {aiKeySet ? <Check className="size-5" /> : <X className="size-5 text-warning" />}
            {aiKeySet ? "المفتاح مضبوط ✓" : "المفتاح غير مضبوط. يُضاف في إعدادات الخادم (AI_API_KEY) وليس من هنا."}
          </p>
          <SwitchRow label="تفعيل الذكاء الاصطناعي" checked={v.ai.enabled} onChange={(x) => setAi({ enabled: x })} />
          <div className={cn("space-y-3", !v.ai.enabled && "opacity-60")}>
            <SwitchRow
              label="تلخيص وتصنيف ملاحظات الزبائن"
              hint="يُرسل نص الملاحظات فقط، بدون أسماء أو أرقام"
              checked={v.ai.summarize_feedback}
              onChange={(x) => setAi({ summarize_feedback: x })}
            />
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-base">المزوّد</Label>
                <Select value={v.ai.provider} onValueChange={(x) => setAi({ provider: x })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AI_PROVIDERS.map((p) => (
                      <SelectItem key={p.key} value={p.key}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ai-limit" className="text-base">
                  حد الإنفاق الشهري (اختياري)
                </Label>
                <Input
                  id="ai-limit"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  dir="ltr"
                  className="qty text-start"
                  placeholder="بدون حد"
                  value={v.ai.monthly_limit ?? ""}
                  onChange={(e) => setAi({ monthly_limit: e.target.value === "" ? null : Math.round(Number(e.target.value)) })}
                />
              </div>
            </div>
          </div>
          <SaveBar k="features" value={v} label="الميزات الاختيارية" />
        </CardContent>
      </Card>
    </div>
  );
}

function EvaluationTab({ initial }: { initial: AllSettings["evaluation"] }) {
  const [v, setV] = useState(initial);
  return (
    <Card>
      <CardHeader>
        <CardTitle>التقييم</CardTitle>
        <p className="text-sm text-muted-foreground">المدة الافتراضية لدورة التقييم عند الإرسال. يمكن تغييرها لكل دورة.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div role="radiogroup" aria-label="مدة الدورة" className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {CYCLES.map((c) => (
            <button
              key={c.key}
              type="button"
              role="radio"
              aria-checked={v.default_cycle === c.key}
              onClick={() => setV({ default_cycle: c.key })}
              className={cn(
                "h-12 rounded-md border font-medium",
                v.default_cycle === c.key ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
        <SaveBar k="evaluation" value={v} label="إعدادات التقييم" />
      </CardContent>
    </Card>
  );
}

function MaintenanceTab({ initial }: { initial: AllSettings["maintenance"] }) {
  const [v, setV] = useState(initial);
  const [newType, setNewType] = useState("");
  const setType = (i: number, t: string) =>
    setV((s) => ({ ...s, problem_types: s.problem_types.map((x, j) => (j === i ? t : x)) }));
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>أنواع الأعطال</CardTitle>
          <p className="text-sm text-muted-foreground">تظهر للزبون في فورم طلب الصيانة.</p>
        </CardHeader>
        <CardContent className="space-y-2">
          {v.problem_types.map((t, i) => (
            <div key={i} className="flex gap-2">
              <Input value={t} onChange={(e) => setType(i, e.target.value)} aria-label={`نوع العطل ${i + 1}`} />
              <Button
                variant="outline"
                size="icon"
                aria-label={`حذف ${t}`}
                onClick={() => setV((s) => ({ ...s, problem_types: s.problem_types.filter((_, j) => j !== i) }))}
              >
                <Trash2 className="size-4 text-danger" />
              </Button>
            </div>
          ))}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newType.trim()) return;
              setV((s) => ({ ...s, problem_types: [...s.problem_types, newType.trim()] }));
              setNewType("");
            }}
          >
            <Input value={newType} onChange={(e) => setNewType(e.target.value)} placeholder="نوع جديد، مثل: تكييف" aria-label="نوع عطل جديد" />
            <Button type="submit" variant="outline">
              <Plus className="size-4" />
              إضافة
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>حماية رابط البوابة</CardTitle>
          <p className="text-sm text-muted-foreground">يحدّ من إساءة استخدام رابط الزبون العام.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1 md:max-w-xs">
            <Label htmlFor="portal-limit" className="text-base">
              الحد الأقصى للطلبات من نفس الجهاز باليوم
            </Label>
            <Input
              id="portal-limit"
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              dir="ltr"
              className="qty text-start"
              value={Number.isFinite(v.portal_daily_limit) ? v.portal_daily_limit : ""}
              onChange={(e) => setV({ ...v, portal_daily_limit: e.target.value === "" ? NaN : Math.round(Number(e.target.value)) })}
            />
          </div>
          <SaveBar k="maintenance" value={v} label="إعدادات الصيانة والبوابة" />
        </CardContent>
      </Card>
    </div>
  );
}

function DepartmentsTab({ departments }: { departments: Dept[] }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [toDelete, setToDelete] = useState<Dept | null>(null);
  const [pending, run] = useAction();

  return (
    <Card>
      <CardHeader>
        <CardTitle>الأقسام</CardTitle>
        <p className="text-sm text-muted-foreground">تظهر في ملف المستخدم وفلاتر قائمة المستخدمين.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y rounded-md border">
          {departments.map((d) => (
            <li key={d.id} className="flex min-h-14 items-center gap-2 px-3">
              {editing === d.id ? (
                <form
                  className="flex flex-1 gap-2 py-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(() => renameDepartmentAction(d.id, editName), "تم تعديل اسم القسم ✓", () => setEditing(null));
                  }}
                >
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} aria-label="اسم القسم" autoFocus />
                  <Button type="submit" disabled={pending}>
                    حفظ
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
                    إلغاء
                  </Button>
                </form>
              ) : (
                <>
                  <span className="flex-1 text-base">{d.name}</span>
                  {d.used && <span className="text-sm text-muted-foreground">مستخدم</span>}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`تعديل ${d.name}`}
                    onClick={() => {
                      setEditing(d.id);
                      setEditName(d.name);
                    }}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`حذف ${d.name}`}
                    disabled={d.used}
                    title={d.used ? "لا يمكن حذف قسم فيه مستخدمون" : undefined}
                    onClick={() => setToDelete(d)}
                  >
                    <Trash2 className="size-4 text-danger" />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => addDepartmentAction(name), `تم إضافة قسم ${name.trim()} ✓`, () => setName(""));
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم القسم الجديد" aria-label="اسم القسم الجديد" />
          <Button type="submit" disabled={pending}>
            <Plus className="size-4" />
            إضافة
          </Button>
        </form>
      </CardContent>
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`حذف قسم ${toDelete?.name ?? ""}؟`}
        confirmLabel="حذف القسم"
        pending={pending}
        onConfirm={() => toDelete && run(() => deleteDepartmentAction(toDelete.id), "تم حذف القسم ✓", () => setToDelete(null))}
      />
    </Card>
  );
}
