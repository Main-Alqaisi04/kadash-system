"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CircleAlert,
  CircleCheck,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  PackageOpen,
  Plus,
  Printer,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { StatusBadge } from "@/components/common/status-badge";
import { FlexMapper } from "./flex-mapper";
import { PreviewTable, type PreviewRow } from "@/components/import/preview-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadXlsx, MAX_FILE_BYTES, readGrids, sha256, XLSX_ACCEPT } from "@/lib/excel";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import {
  autoMatch,
  findProject,
  HOLDER_TYPE_LABEL,
  parseCustodyWorkbook,
  type Directory,
  type HolderChoice,
  type Grid,
  type LayoutColumn,
  type ParsedLayout,
} from "@/lib/import/custody-layout";
import { CONDITION_LABEL } from "@/lib/import/normalize";
import type { UnitRow } from "@/lib/import/units";
import { buildPayload, validateLayout, type ExistingItem, type UnitDecision } from "@/lib/import/validate";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import {
  checkHashAction,
  createContractorAction,
  createProjectQuickAction,
  importOpeningAction,
  setImportClassAction,
  reverseOpeningAction,
  type ImportResult,
} from "./actions";

export type ImportHistory = {
  id: string;
  fileName: string;
  asOf: string;
  items: number;
  holders: number;
  lines: number;
  createdAt: string;
  by: string;
  reversedAt: string | null;
  reverseReason: string | null;
  blocked: boolean;
};

type Loaded = { name: string; hash: string; layout: ParsedLayout; importedAt: string | null };

const NONE = "__none";
const ADD_CONTRACTOR = "__add";
const encode = (h: HolderChoice | null) => (h ? `${h.kind}:${h.ref}` : NONE);

export function OpeningView({
  units,
  items,
  directory,
  roleOf,
  history,
  groups = [],
}: {
  units: UnitRow[];
  items: ExistingItem[];
  directory: Directory;
  roleOf: Record<string, string>;
  history: ImportHistory[];
  groups?: { id: string; name: string }[];
}) {
  const [file, setFile] = useState<Loaded | null>(null);
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [overrides, setOverrides] = useState<Record<string, HolderChoice | null>>({});
  const [decisions, setDecisions] = useState<Record<string, UnitDecision>>({});
  const [skipErrors, setSkipErrors] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [flex, setFlex] = useState<{ name: string; hash: string; grids: Grid[]; importedAt: string | null } | null>(null);
  const [cls, setCls] = useState<"tool" | "consumable">("tool");
  const [groupId, setGroupId] = useState("");
  const [pending, run] = useAction();

  async function onFile(f: File | undefined) {
    setFileError(null);
    setResult(null);
    setFlex(null);
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) return setFileError("الملف أكبر من 10 ميغابايت.");
    setReading(true);
    let stage = "read";
    try {
      const buf = await f.arrayBuffer();
      stage = "parse";
      const [grids, hash] = await Promise.all([readGrids(buf), sha256(buf)]);
      if (!grids.length || grids.every((g) => !g.rows.some((r) => r.some((c) => c !== null && c !== "")))) {
        return setFileError("الملف فارغ: لا توجد بيانات في أي ورقة.");
      }
      stage = "layout";
      const layout = parseCustodyWorkbook(grids);
      stage = "server";
      const check = await checkHashAction(hash);
      if (!layout.columns.length) {
        setFile(null);
        setFlex({ name: f.name, hash, grids, importedAt: check.ok ? (check.data?.importedAt ?? null) : null });
        return;
      }
      setFile({ name: f.name, hash, layout, importedAt: check.ok ? (check.data?.importedAt ?? null) : null });
      setDate(layout.date ?? new Date().toISOString().slice(0, 10));
      setOverrides({});
      setDecisions({});
      setSkipErrors(false);
    } catch (e) {
      console.error("[opening] file import failed at stage:", stage, e);
      setFileError(
        stage === "parse"
          ? "صيغة الملف غير صالحة: ليس ملف Excel (.xlsx أو .xls) سليماً."
          : stage === "layout"
            ? "تعذر فهم أعمدة الملف: تأكد أن الصفوف والأعمدة بنفس تنسيق ملف العهدة."
            : stage === "server"
              ? "تعذر الاتصال بالخادم للتحقق من الملف. حاول مرة أخرى."
              : "تعذرت قراءة الملف من الجهاز. اختره من جديد.",
      );
    } finally {
      setReading(false);
    }
  }

  // Auto-matching is derived, so a project or contractor created on this screen maps at once.
  const mapping = useMemo(() => {
    const m: Record<string, HolderChoice | null> = {};
    for (const c of file?.layout.columns ?? []) m[c.id] = c.id in overrides ? overrides[c.id] : autoMatch(c, directory);
    return m;
  }, [file, overrides, directory]);

  const validation = useMemo(
    () => (file ? validateLayout(file.layout, units, items, mapping, decisions) : null),
    [file, units, items, mapping, decisions],
  );

  const usedColumns = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of file?.layout.rows ?? []) for (const c of r.cells) if (c.qty !== 0) n.set(c.columnId, (n.get(c.columnId) ?? 0) + 1);
    return n;
  }, [file]);

  const t = validation?.totals;
  const blocked = !!file?.importedAt;
  const unresolvedUnits = validation?.unknownUnits.filter((u) => !decisions[u.key]) ?? [];
  const canConfirm = !!file && !!t && !blocked && t.lines > 0 && (t.errors === 0 || skipErrors) && !!date;

  function confirm() {
    if (!file || !validation) return;
    const payload = buildPayload(validation, validation.unknownUnits, mapping, decisions, {
      fileName: file.name,
      fileHash: file.hash,
      date,
    });
    run(
      () => importOpeningAction(payload),
      (d) => `تم الاستيراد: ${d?.lines ?? 0} سطر عند ${d?.holders ?? 0} حائز`,
      async (d) => {
        // the new items start as عدة: apply the type / group the admin chose before importing
        if (d && (cls !== "tool" || groupId)) await setImportClassAction(d.import_id, cls, groupId || null);
        setResult(d ?? null);
        setFile(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      },
    );
  }

  return (
    <div className="space-y-6">
      {result && <ResultCard result={result} onAgain={() => setResult(null)} />}

      {!result && (
        <section className="space-y-3">
          <StepTitle n={1} title="الملف" />
          <label
            className={cn(
              "flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-card p-6 text-center hover:bg-muted/50",
              reading && "pointer-events-none opacity-60",
            )}
          >
            <FileSpreadsheet className="size-10 text-muted-foreground" />
            <span className="text-lg font-bold">{reading ? "جارٍ قراءة الملف…" : (file?.name ?? "اختيار ملف")}</span>
            <span className="text-sm text-muted-foreground">ملف Excel بشكل &quot;إستلام عهدة&quot;: ورقة لكل نوع مسؤول، وعمود لكل مشروع والمستودع.</span>
            <span className={buttonVariants({ variant: "outline" })}>اختيار ملف</span>
            <input type="file" accept={XLSX_ACCEPT} className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            ما عندك ملف جاهز؟
            <button type="button" className="font-medium text-primary underline" onClick={() => downloadXlsx("قالب-الاستيراد.xlsx", [{ name: "المواد", rows: [["الاسم", "الوحدة", "الكمية"], ["مثال: مفك براغي", "حبة", 5]] }])}>
              نزّل قالباً فارغاً
            </button>
            (أعمدة الاسم والوحدة والكمية) وعبّئه ثم ارفعه هنا.
          </p>
          {fileError && <Alert tone="danger">{fileError}</Alert>}
          {flex?.importedAt && <Alert tone="danger">هذا الملف استُورد بتاريخ {formatDateTime(flex.importedAt)}. اعكس الاستيراد السابق من السجل أدناه لإعادته.</Alert>}
          {flex && !flex.importedAt && (
            <FlexMapper
              grids={flex.grids}
              fileName={flex.name}
              onCancel={() => setFlex(null)}
              onBuild={(layout) => {
                setFile({ name: flex.name, hash: flex.hash, layout, importedAt: null });
                setDate(new Date().toISOString().slice(0, 10));
                setOverrides({});
                setDecisions({});
                setSkipErrors(false);
                setFlex(null);
              }}
            />
          )}
          {blocked && (
            <Alert tone="danger">
              هذا الملف استُورد بتاريخ {formatDateTime(file!.importedAt!)}. لا يمكن استيراده مرة ثانية. لإعادته، اعكس الاستيراد السابق من
              السجل أدناه.
            </Alert>
          )}
          {file?.layout.problems.map((p) => (
            <Alert key={p} tone="danger">
              {p}
            </Alert>
          ))}
        </section>
      )}

      {file && validation && t && !blocked && (
        <>
          {/* Summary bar */}
          <div className="sticky top-14 z-20 space-y-3 rounded-lg border bg-card p-3 shadow-sm md:top-16">
            <p className="text-base font-medium">
              {formatNumber(t.items)} مادة ({formatNumber(t.newItems)} جديدة)، {t.holders} حائز، {formatNumber(t.lines)} سطر،{" "}
              <span className={t.errors ? "font-bold text-danger" : "text-success"}>{t.errors} أخطاء</span>
              {t.warnings > 0 && <span className="text-muted-foreground">، {t.warnings} تنبيهات</span>}
            </p>
            {t.errors > 0 && (
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border border-danger/40 bg-danger/8 px-3">
                <Checkbox checked={skipErrors} onCheckedChange={(v) => setSkipErrors(!!v)} />
                <span>تخطّي الصفوف التي فيها أخطاء ({t.errors}) واستيراد الباقي</span>
              </label>
            )}
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Button variant="success" size="lg" disabled={!canConfirm || pending} onClick={confirm}>
                {pending ? "جارٍ الاستيراد…" : `تأكيد الاستيراد (${formatNumber(t.lines)} سطر)`}
              </Button>
              <Button variant="secondary" size="lg" disabled={pending} onClick={() => setFile(null)}>
                إلغاء
              </Button>
            </div>
          </div>

          <section className="space-y-3">
            <StepTitle n={2} title="التاريخ" />
            <div className="max-w-xs space-y-1">
              <Input type="date" lang="en-GB" value={date} onChange={(e) => setDate(e.target.value)} aria-label="تاريخ الرصيد" dir="ltr" />
              <p className="text-sm text-muted-foreground">
                {file.layout.date ? `مقروء من الملف: ${formatDate(file.layout.date)}` : "لم يُعثر على تاريخ في الملف."}
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <StepTitle n={3} title="نوع المواد الجديدة ومجموعتها" />
            <p className="text-muted-foreground">يُطبَّق على المواد التي ستُنشأ من هذا الملف فقط. يمكنك تغيير أي مادة لاحقاً من صفحة المواد.</p>
            <div className="grid max-w-md gap-3 sm:grid-cols-2">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="نوع المواد الجديدة">
                {([["tool", "عدة"], ["consumable", "مواد"]] as const).map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={cls === k} onClick={() => setCls(k)} className={cn("h-12 rounded-lg border-2 font-bold", cls === k ? "border-primary bg-primary-soft text-primary" : "bg-card")}>
                    {l}
                  </button>
                ))}
              </div>
              <select aria-label="مجموعة المواد الجديدة" value={groupId} onChange={(e) => setGroupId(e.target.value)} className="h-12 rounded-md border bg-transparent px-3 text-base">
                <option value="">بدون مجموعة</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
          </section>

          <section className="space-y-3">
            <StepTitle
              n={4}
              title="ربط الأعمدة"
              badge={`${file.layout.columns.filter((c) => mapping[c.id]).length}/${file.layout.columns.length}`}
              tone={file.layout.columns.some((c) => !mapping[c.id] && usedColumns.get(c.id)) ? "danger" : "success"}
            />
            <p className="text-muted-foreground">
              كل عمود يُربط بحائز في مشروعه: صاحب الدور المرتبط بالمشروع أولاً، ثم الاسم المكتوب في العنوان، وإلا فاختر يدوياً.
            </p>
            <ColumnsTable
              layout={file.layout}
              mapping={mapping}
              used={usedColumns}
              directory={directory}
              roleOf={roleOf}
              onChange={(id, h) => setOverrides((o) => ({ ...o, [id]: h }))}
            />
          </section>

          <section className="space-y-3">
            <StepTitle
              n={5}
              title="الوحدات"
              badge={validation.unknownUnits.length ? `${unresolvedUnits.length} بانتظار القرار` : "كلها معروفة"}
              tone={unresolvedUnits.length ? "danger" : "success"}
            />
            <p className="text-muted-foreground">
              توحَّد الوحدات تلقائياً (بالحبة، حبة ← حبة). الوحدات غير المعروفة: اربطها بوحدة موجودة أو أنشئها، ويُحفظ قرارك للمرات القادمة.
            </p>
            {validation.unknownUnits.length === 0 ? (
              <p className="flex items-center gap-2 text-success">
                <CircleCheck className="size-5" />
                كل وحدات الملف معروفة.
              </p>
            ) : (
              <ul className="divide-y rounded-lg border bg-card">
                {validation.unknownUnits.map((u) => (
                  <UnitDecisionRow key={u.key} raw={u.raw} count={u.count} units={units} value={decisions[u.key]} onChange={(d) => setDecisions((p) => ({ ...p, [u.key]: d }))} />
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <StepTitle n={6} title="الصفوف" badge={`${formatNumber(validation.lines.length)}`} tone={t.errors ? "danger" : "success"} />
            {t.totalMismatches > 0 && <Alert tone="warning">{t.totalMismatches} صفوف لا يطابق فيها &quot;المجموع&quot; مجموع الأعمدة.</Alert>}
            <PreviewTable
              columns={["الورقة", "الوصف", "الرقم", "العمود", "الكمية", "الوحدة", "الحالة"]}
              labels={{ ok: "مادة موجودة", new: "مادة جديدة" }}
              rows={validation.lines.map(
                (l): PreviewRow => ({
                  key: l.key,
                  level: l.level === "ok" ? (l.itemState === "new" ? "new" : "ok") : l.level,
                  messages: l.messages,
                  cells: [
                    l.sheet,
                    l.name,
                    l.number,
                    file.layout.columns.find((c) => c.id === l.columnId)?.label ?? "",
                    <span key="q" className="font-bold tabular-nums">
                      {formatNumber(l.qty)}
                    </span>,
                    l.unitName ?? (l.unitRaw || "—"),
                    l.condition ? CONDITION_LABEL[l.condition] : l.conditionRaw || "—",
                  ],
                }),
              )}
            />
          </section>
        </>
      )}

      <HistoryList history={history} />
    </div>
  );
}

function StepTitle({ n, title, badge, tone }: { n: number; title: string; badge?: string; tone?: "success" | "danger" }) {
  return (
    <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold">
      <span className="flex size-8 items-center justify-center rounded-full bg-primary text-base text-primary-foreground">{n}</span>
      {title}
      {badge && <StatusBadge tone={tone ?? "neutral"}>{badge}</StatusBadge>}
    </h2>
  );
}

function Alert({ tone, children }: { tone: "danger" | "warning"; children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className={cn(
        "flex items-start gap-2 rounded-md border p-3",
        tone === "danger" ? "border-danger/40 bg-danger/10 text-danger" : "border-warning/50 bg-warning/10",
      )}
    >
      {tone === "danger" ? <CircleAlert className="mt-0.5 size-5 shrink-0" /> : <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" />}
      <span>{children}</span>
    </p>
  );
}

function ColumnsTable({
  layout,
  mapping,
  used,
  directory,
  roleOf,
  onChange,
}: {
  layout: ParsedLayout;
  mapping: Record<string, HolderChoice | null>;
  used: Map<string, number>;
  directory: Directory;
  roleOf: Record<string, string>;
  onChange: (id: string, h: HolderChoice | null) => void;
}) {
  const sheets = [...new Set(layout.columns.map((c) => c.sheet))];
  return (
    <div className="space-y-3">
      {sheets.map((s) => {
        const cols = layout.columns.filter((c) => c.sheet === s);
        const type = cols.find((c) => c.holderType !== "warehouse")?.holderType;
        return (
          <div key={s} className="rounded-lg border bg-card">
            <p className="border-b bg-muted/50 px-3 py-2 font-bold">
              {s}
              {type && <span className="ms-2 text-sm font-normal text-muted-foreground">المسؤول: {HOLDER_TYPE_LABEL[type]}</span>}
            </p>
            <ul className="divide-y">
              {cols.map((c) => (
                <ColumnRow key={c.id} col={c} value={mapping[c.id]} used={used.get(c.id) ?? 0} directory={directory} roleOf={roleOf} onChange={(h) => onChange(c.id, h)} />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function ColumnRow({
  col,
  value,
  used,
  directory,
  roleOf,
  onChange,
}: {
  col: LayoutColumn;
  value: HolderChoice | null;
  used: number;
  directory: Directory;
  roleOf: Record<string, string>;
  onChange: (h: HolderChoice | null) => void;
}) {
  const [pending, run] = useAction();
  const [newContractor, setNewContractor] = useState<string | null>(null);
  const project = findProject(directory, col.projectName);
  const missingProject = col.holderType !== "warehouse" && !project;

  const select = (v: string) => {
    if (v === ADD_CONTRACTOR) {
      setNewContractor(`مقاول ${project?.name ?? ""}`.trim());
      return;
    }
    if (v === NONE) return onChange(null);
    const [kind, ref] = v.split(":") as [HolderChoice["kind"], string];
    onChange({ kind, ref, projectId: kind === "warehouse" ? null : (project?.id ?? null) });
  };

  const matchingUsers = directory.users.filter((u) => u.roleKeys.includes(col.holderType));
  const otherUsers = directory.users.filter((u) => !u.roleKeys.includes(col.holderType));

  return (
    <li className="grid gap-2 p-3 md:grid-cols-[1fr_minmax(16rem,22rem)_auto] md:items-center">
      <div className="min-w-0">
        <p className="font-medium" dir="auto">
          {col.label}
        </p>
        <p className="text-sm text-muted-foreground">
          {col.holderType === "warehouse" ? "مستودع" : `${HOLDER_TYPE_LABEL[col.holderType]} · ${col.projectName ?? "بدون مشروع"}`} · {used} سطر
        </p>
        {col.persons.length > 1 && (
          <p className="mt-1 text-sm text-warning">العنوان فيه {col.persons.length} أسماء: اختر شخصاً واحداً مسؤولاً.</p>
        )}
        {missingProject && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-sm text-danger">المشروع &quot;{col.projectName}&quot; غير موجود.</span>
            {col.projectName && (
              <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => createProjectQuickAction(col.projectName!), `تم إنشاء المشروع ${col.projectName}`)}>
                <Plus />
                إنشاء المشروع
              </Button>
            )}
          </div>
        )}
      </div>

      {newContractor !== null ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (project) run(() => createContractorAction(newContractor, project.id), "تمت إضافة المقاول", () => setNewContractor(null));
          }}
        >
          <Input value={newContractor} onChange={(e) => setNewContractor(e.target.value)} aria-label="اسم المقاول" autoFocus />
          <Button type="submit" variant="success" disabled={pending}>
            حفظ
          </Button>
          <Button type="button" variant="secondary" onClick={() => setNewContractor(null)}>
            إلغاء
          </Button>
        </form>
      ) : (
        <Select value={encode(value)} onValueChange={select} disabled={missingProject}>
          <SelectTrigger className="w-full" aria-label={`حائز العمود ${col.label}`} aria-invalid={!value && used > 0}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>— اختر الحائز —</SelectItem>
            {col.holderType === "warehouse" &&
              directory.warehouses.map((w) => (
                <SelectItem key={w.id} value={`warehouse:${w.id}`}>
                  {w.name}
                </SelectItem>
              ))}
            {col.holderType === "contractor" && (
              <>
                {directory.contractors.map((c) => (
                  <SelectItem key={c.id} value={`party:${c.id}`}>
                    {c.name}
                  </SelectItem>
                ))}
                <SelectItem value={ADD_CONTRACTOR}>+ إضافة مقاول</SelectItem>
              </>
            )}
            {col.holderType !== "warehouse" && col.holderType !== "contractor" && (
              <>
                <SelectGroup>
                  <SelectLabel>{HOLDER_TYPE_LABEL[col.holderType]}</SelectLabel>
                  {matchingUsers.map((u) => (
                    <SelectItem key={u.id} value={`user:${u.id}`}>
                      {u.fullName}
                      {project && u.projectIds.includes(project.id) ? " ✓" : ""}
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectGroup>
                  <SelectLabel>مستخدمون آخرون</SelectLabel>
                  {otherUsers.map((u) => (
                    <SelectItem key={u.id} value={`user:${u.id}`}>
                      {u.fullName} · {roleOf[u.id] ?? ""}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </>
            )}
          </SelectContent>
        </Select>
      )}

      <div className="md:w-24">
        {value ? (
          <StatusBadge tone="success">مربوط</StatusBadge>
        ) : used > 0 ? (
          <StatusBadge tone="danger">اختر</StatusBadge>
        ) : (
          <StatusBadge tone="neutral">فارغ</StatusBadge>
        )}
      </div>
    </li>
  );
}

function UnitDecisionRow({
  raw,
  count,
  units,
  value,
  onChange,
}: {
  raw: string;
  count: number;
  units: UnitRow[];
  value: UnitDecision | undefined;
  onChange: (d: UnitDecision) => void;
}) {
  const sel = !value ? NONE : value.mode === "map" ? `map:${value.target}` : "new";
  return (
    <li className="grid gap-2 p-3 md:grid-cols-[1fr_minmax(14rem,18rem)_auto] md:items-center">
      <p>
        <span className="font-bold">&quot;{raw}&quot;</span>
        <span className="ms-2 text-sm text-muted-foreground">{count} سطر</span>
      </p>
      <Select
        value={sel}
        onValueChange={(v) => {
          if (v === "new") onChange({ mode: "new", name: raw.trim(), allowDecimal: false });
          else if (v.startsWith("map:")) onChange({ mode: "map", target: v.slice(4) });
        }}
      >
        <SelectTrigger className="w-full" aria-label={`الوحدة ${raw}`} aria-invalid={!value}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>— اختر —</SelectItem>
          {units
            .filter((u) => u.active !== false)
            .map((u) => (
              <SelectItem key={u.id} value={`map:${u.name}`}>
                ربطها بـ {u.name}
              </SelectItem>
            ))}
          <SelectItem value="new">وحدة جديدة &quot;{raw.trim()}&quot;</SelectItem>
        </SelectContent>
      </Select>
      <div className="md:w-28">
        {value ? <StatusBadge tone="success">{value.mode === "map" ? "مربوطة" : "جديدة"}</StatusBadge> : <StatusBadge tone="danger">بانتظار</StatusBadge>}
      </div>
    </li>
  );
}

function ResultCard({ result, onAgain }: { result: ImportResult; onAgain: () => void }) {
  return (
    <section className="space-y-4 rounded-lg border border-success/40 bg-success/8 p-4">
      <h2 className="flex items-center gap-2 text-xl font-bold text-success">
        <CircleCheck className="size-6" />
        تم استيراد الرصيد الافتتاحي
      </h2>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ["مواد جديدة", result.items_created],
          ["حائز", result.holders],
          ["سطر", result.lines],
        ].map(([l, v]) => (
          <div key={l as string} className="rounded-md bg-card p-3">
            <dd className="text-2xl font-bold tabular-nums">{formatNumber(v as number)}</dd>
            <dt className="text-sm text-muted-foreground">{l}</dt>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <a href={`/api/pdf/custody?import=${result.import_id}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "success" })}>
          <Printer />
          طباعة كل الإيصالات
        </a>
        <Link href="/items" className={buttonVariants({ variant: "outline" })}>
          <PackageOpen />
          فتح المواد
        </Link>
        <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
          <LayoutDashboard />
          عرض اللوحة
        </Link>
        <Button variant="ghost" onClick={onAgain}>
          استيراد ملف آخر
        </Button>
      </div>
    </section>
  );
}

function HistoryList({ history }: { history: ImportHistory[] }) {
  const [target, setTarget] = useState<ImportHistory | null>(null);
  const [pending, run] = useAction();
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-xl font-bold">
        <History className="size-6 text-muted-foreground" />
        الاستيرادات السابقة
      </h2>
      {history.length === 0 ? (
        <p className="text-muted-foreground">لم يُستورد أي ملف بعد.</p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {history.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="font-medium" dir="auto">
                  {h.fileName}
                </p>
                <p className="text-sm text-muted-foreground">
                  رصيد {formatDate(h.asOf)} · {h.items} مادة جديدة · {h.holders} حائز · {h.lines} سطر · {h.by} · {formatDateTime(h.createdAt)}
                </p>
                {h.reversedAt && (
                  <p className="text-sm text-muted-foreground">
                    عُكس {formatDateTime(h.reversedAt)}: {h.reverseReason}
                  </p>
                )}
                {h.blocked && <p className="text-sm text-warning">لا يمكن عكسه: تحركت عهدة هؤلاء بعده. صحّح بحركة تصحيح.</p>}
              </div>
              {h.reversedAt ? (
                <StatusBadge tone="neutral">معكوس</StatusBadge>
              ) : (
                <Button variant="destructive" disabled={h.blocked || pending} onClick={() => setTarget(h)}>
                  <RotateCcw />
                  عكس الاستيراد
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title="عكس هذا الاستيراد؟"
        description="تُسجَّل حركات تصحيح تُعيد أرصدة هذا الملف إلى صفر. حركات الرصيد الافتتاحي نفسها لا تُعدَّل ولا تُحذف، والمواد المنشأة تبقى."
        confirmLabel="عكس الاستيراد"
        reason={{ label: "سبب العكس" }}
        pending={pending}
        onConfirm={(reason) =>
          target && run(() => reverseOpeningAction(target.id, reason), (n) => `تم عكس الاستيراد بـ ${n} حركة تصحيح`, () => setTarget(null))
        }
      />
    </section>
  );
}
