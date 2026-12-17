"use client";

import { useState } from "react";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copyRulesAction, deleteRuleAction, saveRuleAction } from "@/app/(app)/requests/actions";
import { saveItemAction } from "@/app/(app)/items/actions";
import { selectClass } from "@/components/custody/line-picker";
import type { ItemOption, RuleRow } from "@/lib/data/waste";
import { formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";

/** V2 B6: the form speaks in plain numbers (expected N, green up to G, yellow up to M, red above); the database keeps percentages. */
type Form = { id?: string; itemId: string; scope: "apartment" | "floor"; typeId: string; projectId: string; expected: string; green: string; yellow: string; notes: string };
const EMPTY: Form = { itemId: "", scope: "floor", typeId: "", projectId: "", expected: "", green: "", yellow: "", notes: "" };
const pctOf = (qty: string, expected: string) => String(Math.round((Number(qty) / Number(expected)) * 100));
const qtyOf = (pct: number, expected: number) => String(Math.round(((expected * pct) / 100) * 1000) / 1000);

/** Consumption rules: expected quantity per item × apartment type (or floor), with the green / yellow limits in percent. */
export function RulesManager({ rules, items: baseItems, types, projects, units, canEdit }: { rules: RuleRow[]; items: ItemOption[]; types: { id: string; name: string }[]; projects: { id: string; name: string }[]; units: { id: string; name: string }[]; canEdit: boolean }) {
  const [extra, setExtra] = useState<ItemOption[]>([]);
  const [newItem, setNewItem] = useState<{ name: string; unitId: string } | null>(null);
  const items = [...baseItems, ...extra];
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
      () => saveRuleAction({ id: form.id, itemId: form.itemId, scope: form.scope, typeId: form.typeId || null, projectId: form.projectId || null, expected: form.expected, green: pctOf(form.green || form.expected, form.expected), yellow: pctOf(form.yellow || String(Number(form.expected) * 1.25), form.expected), notes: form.notes }),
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
                    المتوقع {formatNumber(r.expectedQty)} {r.unitName} · أخضر حتى {formatNumber(Number(qtyOf(r.greenPct, r.expectedQty)))} · أصفر حتى {formatNumber(Number(qtyOf(r.yellowPct, r.expectedQty)))} · أحمر فوق ذلك
                    {r.projectName ? ` · مشروع ${r.projectName}` : ""}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex gap-2">
                    <Button variant="outline" aria-label={`تعديل ${r.itemName}`} onClick={() => setForm({ id: r.id, itemId: r.itemId, scope: r.scope, typeId: r.typeId ?? "", projectId: r.projectId ?? "", expected: String(r.expectedQty), green: qtyOf(r.greenPct, r.expectedQty), yellow: qtyOf(r.yellowPct, r.expectedQty), notes: r.notes ?? "" })}>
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
          {!form.id && (
            <div className="space-y-2">
              {!newItem ? (
                <Button type="button" variant="outline" onClick={() => setNewItem({ name: "", unitId: units[0]?.id ?? "" })}>
                  <Plus className="size-5" />
                  المادة غير موجودة؟ أنشئها الآن
                </Button>
              ) : (
                <div className="space-y-2 rounded-lg border border-dashed p-3">
                  <Input aria-label="اسم المادة الجديدة" placeholder="اسم المادة" value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} />
                  <select className={selectClass} aria-label="وحدة المادة الجديدة" value={newItem.unitId} onChange={(e) => setNewItem({ ...newItem, unitId: e.target.value })}>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                  <Button type="button" disabled={pending || !newItem.name.trim()} onClick={() => run(() => saveItemAction({ name: newItem.name, itemClass: "consumable", category: "", unitId: newItem.unitId, shape: "", size: "", estPrice: "", minQty: "", notes: "", active: true, conversions: [] }), "أُنشئت المادة ✓", (id) => { if (!id) return; setExtra((x) => [...x, { id, name: newItem.name.trim(), unit: units.find((u) => u.id === newItem.unitId)?.name ?? "", itemClass: "consumable", shape: null, size: null }]); patch({ itemId: id }); setNewItem(null); })}>
                    إنشاء واختيارها
                  </Button>
                </div>
              )}
            </div>
          )}
          <Field label="تنطبق على" required>
            <select className={selectClass} value={form.scope} onChange={(e) => patch({ scope: e.target.value as Form["scope"] })} aria-label="تنطبق على" disabled={!!form.id}>
              {form.id && form.scope === "apartment" && <option value="apartment">شقة (حسب النموذج القديم)</option>}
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
            <Field label="أخضر حتى (كمية)" required hint="حتى هذه الكمية أخضر.">
              <Input type="number" inputMode="decimal" step="any" aria-label="أخضر حتى" placeholder={form.expected} value={form.green} onChange={(e) => patch({ green: e.target.value })} />
            </Field>
            <Field label="أصفر حتى (كمية)" required hint="فوقه أحمر.">
              <Input type="number" inputMode="decimal" step="any" aria-label="أصفر حتى" placeholder={form.expected ? String(Number(form.expected) * 1.25) : ""} value={form.yellow} onChange={(e) => patch({ yellow: e.target.value })} />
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
