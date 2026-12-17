"use client";

import { useState } from "react";
import { Copy, Pencil, Plus, Send, ShieldCheck, Trash2, X } from "lucide-react";
import { approveTemplateAction, copyTemplateAction, deleteTemplateAction, saveTemplateAction, sendCycleAction } from "@/app/(app)/evaluations/actions";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { StatusBadge } from "@/components/common/status-badge";
import { selectClass } from "@/components/custody/line-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Person, Template } from "@/lib/data/evaluations";
import { AUDIENCE_LABEL, scaleMax } from "@/lib/evaluations";
import { useAction } from "@/lib/use-action";

type Row = { label: string; weight: string; stage: "1" | "2" | "both" };
const STAGE_OPTIONS: [Row["stage"], string][] = [["both", "المرحلتان"], ["1", "الأولى فقط"], ["2", "الثانية فقط"]];

/** Admin: build forms (items, weights, scale, colours, stage), approve, copy, and send as a dated cycle. */
export function TemplateManager({ templates, people, defaultDays }: { templates: Template[]; people: Person[]; defaultDays: number }) {
  const [pending, run] = useAction();
  const [edit, setEdit] = useState<Template | "new" | null>(null);
  const [send, setSend] = useState<Template | null>(null);
  const [del, setDel] = useState<Template | null>(null);
  const [approve, setApprove] = useState<Template | null>(null);

  return (
    <div className="space-y-4">
      <Button variant="success" onClick={() => setEdit("new")}>
        <Plus className="size-5" />
        فورم جديد
      </Button>
      <div className="space-y-3">
        {templates.map((t) => (
          <div key={t.id} className="rounded-lg border bg-card p-4" data-template={t.name}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-lg font-bold">{t.name}</div>
                <div className="text-muted-foreground">
                  {t.criteria.length} بنود · المقياس {t.scale === "stars5" ? "نجوم (٥)" : "٠–١٠"} · أخضر من {t.thresholds.green_min}٪ وأصفر من {t.thresholds.yellow_min}٪
                </div>
              </div>
              <StatusBadge tone={t.status === "approved" ? "success" : "warning"}>{t.status === "approved" ? "معتمد" : "مسودة"}</StatusBadge>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {t.status === "draft" ? (
                <>
                  <Button variant="outline" onClick={() => setEdit(t)}>
                    <Pencil className="size-5" />
                    تعديل
                  </Button>
                  <Button variant="success" onClick={() => setApprove(t)}>
                    <ShieldCheck className="size-5" />
                    اعتماد
                  </Button>
                  <Button variant="outline" onClick={() => setDel(t)}>
                    <Trash2 className="size-5" />
                    حذف
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="success" onClick={() => setSend(t)}>
                    <Send className="size-5" />
                    إرسال
                  </Button>
                  <Button variant="outline" disabled={pending} onClick={() => run(() => copyTemplateAction(t.id), "تم النسخ كمسودة ✓")}>
                    <Copy className="size-5" />
                    نسخ كمسودة
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}
        {!templates.length && <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">لا توجد فورمات بعد. ابدأ بـ «فورم جديد».</p>}
      </div>

      {edit && <Builder key={edit === "new" ? "new" : edit.id} template={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {send && <SendSheet key={send.id} template={send} people={people} defaultDays={defaultDays} onClose={() => setSend(null)} />}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title="حذف المسودة؟"
        description={del?.name}
        confirmLabel="حذف"
        pending={pending}
        onConfirm={() => del && run(() => deleteTemplateAction(del.id), "تم حذف المسودة ✓", () => setDel(null))}
      />
      <ConfirmDialog
        open={!!approve}
        onOpenChange={(o) => !o && setApprove(null)}
        title="اعتماد الفورم؟"
        description="بعد الاعتماد لا يمكن تعديل البنود والأوزان. تستطيع نسخه كمسودة وتعديل النسخة."
        confirmLabel="اعتماد"
        tone="success"
        pending={pending}
        onConfirm={() => approve && run(() => approveTemplateAction(approve.id), "تم اعتماد الفورم ✓", () => setApprove(null))}
      />
    </div>
  );
}

function Builder({ template, onClose }: { template: Template | null; onClose: () => void }) {
  const [name, setName] = useState(template?.name ?? "");
  const [scale, setScale] = useState<"0-10" | "stars5">(template?.scale ?? "0-10");
  const [green, setGreen] = useState(String(template?.thresholds.green_min ?? 80));
  const [yellow, setYellow] = useState(String(template?.thresholds.yellow_min ?? 60));
  const [rows, setRows] = useState<Row[]>(
    template?.criteria.length ? template.criteria.map((c) => ({ label: c.label, weight: String(c.weight), stage: c.stage })) : [{ label: "", weight: "1", stage: "both" }],
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useAction();
  const total = rows.reduce((a, r) => a + (Number(r.weight) > 0 ? Number(r.weight) : 0), 0);
  const set = (i: number, patch: Partial<Row>) => setRows((p) => p.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      wide
      title={template ? "تعديل الفورم" : "فورم جديد"}
      description="الدرجة النهائية = المتوسط المرجّح: كل بند × وزنه ÷ مجموع الأوزان."
      pending={pending}
      onSubmit={() => {
        setError(null);
        if (name.trim().length < 2) return setError("اكتب اسم الفورم.");
        if (!(Number(green) > Number(yellow))) return setError("حدّ الأخضر يجب أن يكون أكبر من حدّ الأصفر.");
        if (!rows.some((r) => r.label.trim())) return setError("أضف بنداً واحداً على الأقل.");
        run(
          () => saveTemplateAction({ id: template?.id, name, scale, greenMin: Number(green), yellowMin: Number(yellow), criteria: rows.map((r) => ({ label: r.label, weight: Number(r.weight), stage: r.stage })) }),
          "تم حفظ الفورم ✓",
          onClose,
        );
      }}
    >
      <Field label="اسم الفورم" required>
        <Input aria-label="اسم الفورم" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="المقياس">
        <select className={selectClass} aria-label="المقياس" value={scale} onChange={(e) => setScale(e.target.value as "0-10" | "stars5")}>
          <option value="0-10">من ٠ إلى ١٠</option>
          <option value="stars5">نجوم (١–٥)</option>
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="أخضر من (٪)" hint={`من ${scaleMax(scale)} درجة`}>
          <Input aria-label="أخضر من" inputMode="numeric" value={green} onChange={(e) => setGreen(e.target.value)} />
        </Field>
        <Field label="أصفر من (٪)" hint="ما دونه أحمر">
          <Input aria-label="أصفر من" inputMode="numeric" value={yellow} onChange={(e) => setYellow(e.target.value)} />
        </Field>
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold">البنود</h3>
          <span className="text-muted-foreground">مجموع الأوزان: {total}</span>
        </div>
        {rows.map((r, i) => (
          <div key={i} className="space-y-2 rounded-lg border p-3" data-criterion-row>
            <div className="flex gap-2">
              <Input aria-label={`البند ${i + 1}`} placeholder="نص البند" value={r.label} onChange={(e) => set(i, { label: e.target.value })} />
              <Button type="button" variant="outline" aria-label="حذف البند" disabled={rows.length === 1} onClick={() => setRows((p) => p.filter((_, j) => j !== i))}>
                <X className="size-5" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input aria-label={`وزن البند ${i + 1}`} inputMode="decimal" placeholder="الوزن" value={r.weight} onChange={(e) => set(i, { weight: e.target.value })} />
              <select className={selectClass} aria-label={`مرحلة البند ${i + 1}`} value={r.stage} onChange={(e) => set(i, { stage: e.target.value as Row["stage"] })}>
                {STAGE_OPTIONS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
        <Button type="button" variant="outline" onClick={() => setRows((p) => [...p, { label: "", weight: "1", stage: "both" }])}>
          <Plus className="size-5" />
          إضافة بند
        </Button>
        <p className="text-muted-foreground">إن لم تضع بنوداً للمرحلة الثانية تنتهي الدورة بعد تقييم المدير الأول.</p>
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
          {error}
        </p>
      )}
    </FormSheet>
  );
}

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000).toISOString().slice(0, 10);

function SendSheet({ template, people, defaultDays, onClose }: { template: Template; people: Person[]; defaultDays: number; onClose: () => void }) {
  const now = new Date();
  const [name, setName] = useState(`${template.name} ${now.getFullYear()}`);
  const [starts, setStarts] = useState(addDays(now, 0));
  const [ends, setEnds] = useState(addDays(now, defaultDays));
  const [mode, setMode] = useState("all_employees");
  const [include, setInclude] = useState<string[]>([]);
  const [exclude, setExclude] = useState<string[]>([]);
  const [shortName, setShortName] = useState("");
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useAction();
  const list = people.filter((p) => !q || p.name.includes(q));
  const toggle = (set: (f: (p: string[]) => string[]) => void, id: string) => set((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      wide
      title={`إرسال: ${template.name}`}
      description="كل إرسال ينشئ دورة بتاريخ بداية ونهاية. تصل كل شخص مهمة في «مهامي»."
      submitLabel="إرسال الدورة"
      pending={pending}
      onSubmit={() => {
        setError(null);
        if (!name.trim()) return setError("اكتب اسم الدورة.");
        if (ends < starts) return setError("تاريخ النهاية يجب أن يكون بعد البداية.");
        if (mode === "custom" && !include.length) return setError("اختر شخصاً واحداً على الأقل.");
        run(
          () => sendCycleAction({ templateId: template.id, name, startsOn: starts, endsOn: ends, mode, include: mode === "custom" ? include : [], exclude, shortName }),
          (d) => `تم إرسال التقييم إلى ${d?.count ?? 0} شخص ✓`,
          onClose,
        );
      }}
    >
      <Field label="اسم الدورة" required>
        <Input aria-label="اسم الدورة" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="اسم مختصر أو رقم (للمتابعة)">
        <Input aria-label="اسم مختصر" maxLength={12} placeholder="مثال: ١ أو صيف" value={shortName} onChange={(e) => setShortName(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="البداية">
          <Input type="date" aria-label="البداية" value={starts} onChange={(e) => setStarts(e.target.value)} />
        </Field>
        <Field label="النهاية">
          <Input type="date" aria-label="النهاية" value={ends} onChange={(e) => setEnds(e.target.value)} />
        </Field>
      </div>
      <Field label="الجمهور">
        <select className={selectClass} aria-label="الجمهور" value={mode} onChange={(e) => setMode(e.target.value)}>
          {Object.entries(AUDIENCE_LABEL).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Input aria-label="بحث بالاسم" placeholder="بحث بالاسم…" value={q} onChange={(e) => setQ(e.target.value)} />
      {mode === "custom" && <PickList title="الأشخاص المحددون" people={list} chosen={include} onToggle={(id) => toggle(setInclude, id)} />}
      <PickList title="استثناء أشخاص" people={list} chosen={exclude} onToggle={(id) => toggle(setExclude, id)} />
      {error && (
        <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
          {error}
        </p>
      )}
    </FormSheet>
  );
}

function PickList({ title, people, chosen, onToggle }: { title: string; people: Person[]; chosen: string[]; onToggle: (id: string) => void }) {
  return (
    <div>
      <h3 className="mb-2 font-bold">
        {title} {chosen.length > 0 && <span className="text-muted-foreground">({chosen.length})</span>}
      </h3>
      <ul className="max-h-48 divide-y overflow-y-auto rounded-lg border" aria-label={title}>
        {people.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3">
              <input type="checkbox" className="size-5" aria-label={`${title}: ${p.name}`} checked={chosen.includes(p.id)} onChange={() => onToggle(p.id)} />
              <span className="flex-1">{p.name}</span>
              <span className="text-muted-foreground">{p.role}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
