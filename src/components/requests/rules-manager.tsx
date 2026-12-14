"use client";

import { useState } from "react";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copyRulesAction, deleteRuleAction, saveRuleAction } from "@/app/(app)/requests/actions";
import { selectClass } from "@/components/custody/line-picker";
import type { ItemOption, RuleRow } from "@/lib/data/waste";
import { formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";

type Form = { id?: string; itemId: string; scope: "apartment" | "floor"; typeId: string; projectId: string; expected: string; green: string; yellow: string; notes: string };
const EMPTY: Form = { itemId: "", scope: "apartment", typeId: "", projectId: "", expected: "", green: "100", yellow: "125", notes: "" };

/** Consumption rules: expected quantity per item × apartment type (or floor), with the green / yellow limits in percent. */
export function RulesManager({ rules, items, types, projects, canEdit }: { rules: RuleRow[]; items: ItemOption[]; types: { id: string; name: string }[]; projects: { id: string; name: string }[]; canEdit: boolean }) {
  const [form, setForm] = useState<Form | null>(null);
  const [copy, setCopy] = useState<{ from: string; to: string; overwrite: boolean } | null>(null);
  const [del, setDel] = useState<RuleRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useAction();
  const patch = (p: Partial<Form>) => setForm((f) => (f ? { ...f, ...p } : f));

  const groups = new Map<string, RuleRow[]>();
  for (const r of rules) groups.set(r.scope === "floor" ? "الطابق (كل الطابق)" : (r.typeName ?? "—"), [...(groups.get(r.scope === "floor" ? "الطابق (كل الطابق)" : (r.typeName ?? "—")) ?? []), r]);

  function save() {
    if (!form) return;
    setError(null);
    run(
      () => saveRuleAction({ id: form.id, itemId: form.itemId, scope: form.scope, typeId: form.typeId || null, projectId: form.projectId || null, expected: form.expected, green: form.green, yellow: form.yellow, notes: form.notes }),
      "تم حفظ القاعدة ✓",
      () => setForm(null),
    );
  }

  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button variant="success" onClick={() => setForm({ ...EMPTY })}>
            <Plus className="size-5" />
            إضافة قاعدة
          </Button>
          <Button variant="outline" onClick={() => setCopy({ from: "", to: "", overwrite: false })} disabled={types.length < 2}>
            <Copy className="size-5" />
            نسخ من نموذج إلى آخر
          </Button>
        </div>
      )}
      {!rules.length && <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">لا توجد قواعد بعد. المواد بلا قاعدة تُطلب بلا ضابط ولا اعتماد.</p>}
      {[...groups].map(([name, rs]) => (
        <section key={name} className="rounded-lg border bg-card">
          <h2 className="border-b px-4 py-3 text-lg font-bold">{name}</h2>
          <ul className="divide-y">
            {rs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-bold">{r.itemName}</p>
                  <p className="text-sm text-muted-foreground">
                    المتوقع {formatNumber(r.expectedQty)} {r.unitName} · أخضر حتى {r.greenPct}% · أصفر حتى {r.yellowPct}% · أحمر أعلى
                    {r.projectName ? ` · مشروع ${r.projectName}` : ""}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex gap-2">
                    <Button variant="outline" aria-label={`تعديل ${r.itemName}`} onClick={() => setForm({ id: r.id, itemId: r.itemId, scope: r.scope, typeId: r.typeId ?? "", projectId: r.projectId ?? "", expected: String(r.expectedQty), green: String(r.greenPct), yellow: String(r.yellowPct), notes: r.notes ?? "" })}>
                      <Pencil className="size-5" />
                    </Button>
                    <Button variant="outline" aria-label={`حذف ${r.itemName}`} onClick={() => setDel(r)}>
                      <Trash2 className="size-5" />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {form && (
        <FormSheet open onOpenChange={(o) => !o && setForm(null)} title={form.id ? "تعديل قاعدة" : "قاعدة استهلاك جديدة"} description="للمواد المستهلكة فقط." onSubmit={save} pending={pending} submitLabel="حفظ القاعدة">
          <Field label="المادة" required>
            <select className={selectClass} value={form.itemId} onChange={(e) => patch({ itemId: e.target.value })} aria-label="المادة" disabled={!!form.id}>
              <option value="">اختر…</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="تنطبق على" required>
            <select className={selectClass} value={form.scope} onChange={(e) => patch({ scope: e.target.value as Form["scope"] })} aria-label="تنطبق على" disabled={!!form.id}>
              <option value="apartment">شقة (حسب النموذج)</option>
              <option value="floor">طابق كامل</option>
            </select>
          </Field>
          {form.scope === "apartment" && (
            <Field label="نموذج الشقة" required>
              <select className={selectClass} value={form.typeId} onChange={(e) => patch({ typeId: e.target.value })} aria-label="نموذج الشقة" disabled={!!form.id}>
                <option value="">اختر…</option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="مشروع محدد (اختياري)" hint="القاعدة الخاصة بمشروع تتقدم على العامة.">
            <select className={selectClass} value={form.projectId} onChange={(e) => patch({ projectId: e.target.value })} aria-label="المشروع" disabled={!!form.id}>
              <option value="">كل المشاريع</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="الكمية المتوقعة" required>
            <Input type="number" inputMode="decimal" min={0} step="any" aria-label="الكمية المتوقعة" value={form.expected} onChange={(e) => patch({ expected: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="الأخضر حتى %" required>
              <Input type="number" inputMode="numeric" aria-label="حد الأخضر" value={form.green} onChange={(e) => patch({ green: e.target.value })} />
            </Field>
            <Field label="الأصفر حتى %" required hint="فوقه أحمر.">
              <Input type="number" inputMode="numeric" aria-label="حد الأصفر" value={form.yellow} onChange={(e) => patch({ yellow: e.target.value })} />
            </Field>
          </div>
          <Field label="ملاحظة">
            <Input aria-label="ملاحظة" value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
          </Field>
          {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
        </FormSheet>
      )}

      {copy && (
        <FormSheet
          open
          onOpenChange={(o) => !o && setCopy(null)}
          title="نسخ القواعد بين النماذج"
          description="تُنسخ كل قواعد الشقة من النموذج الأول إلى الثاني. القواعد الموجودة تبقى كما هي ما لم تختر الاستبدال."
          pending={pending}
          submitLabel="نسخ"
          onSubmit={() => run(() => copyRulesAction(copy.from, copy.to, copy.overwrite), (d) => `تم نسخ ${d?.count ?? 0} قاعدة ✓`, () => setCopy(null))}
        >
          <Field label="من نموذج" required>
            <select className={selectClass} value={copy.from} onChange={(e) => setCopy({ ...copy, from: e.target.value })} aria-label="من نموذج">
              <option value="">اختر…</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="إلى نموذج" required>
            <select className={selectClass} value={copy.to} onChange={(e) => setCopy({ ...copy, to: e.target.value })} aria-label="إلى نموذج">
              <option value="">اختر…</option>
              {types.filter((t) => t.id !== copy.from).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <label className="flex items-center gap-2 text-base">
            <input type="checkbox" className="size-5" checked={copy.overwrite} onChange={(e) => setCopy({ ...copy, overwrite: e.target.checked })} />
            استبدال القواعد الموجودة
          </label>
        </FormSheet>
      )}

      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={`حذف قاعدة ${del?.itemName ?? ""}؟`}
        description="تصبح هذه المادة بلا ضابط لهذا النموذج. الطلبات السابقة لا تتغير."
        confirmLabel="حذف القاعدة"
        pending={pending}
        onConfirm={() => run(() => deleteRuleAction(del!.id), "تم حذف القاعدة.", () => setDel(null))}
      />
    </div>
  );
}
