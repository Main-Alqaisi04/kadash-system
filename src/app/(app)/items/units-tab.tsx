"use client";

import { useState } from "react";
import { Pencil, Plus, Ruler, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { UnitFull } from "@/lib/data/items";
import { useAction } from "@/lib/use-action";
import { deleteUnitAction, saveUnitAction, type UnitInput } from "./actions";

export function UnitsTab({ units, canEdit }: { units: UnitFull[]; canEdit: boolean }) {
  const [form, setForm] = useState<UnitInput | null>(null);
  const [del, setDel] = useState<UnitFull | null>(null);
  const [pending, run] = useAction();

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">
        الأسماء البديلة تُوحِّد الوحدات عند الاستيراد: &quot;بالحبة&quot; و&quot;حبة&quot; تصبحان &quot;حبة&quot;.
      </p>
      {canEdit && (
        <Button onClick={() => setForm({ name: "", aliases: "", allowDecimal: false, active: true })}>
          <Plus />
          إضافة وحدة
        </Button>
      )}
      {units.length === 0 ? (
        <EmptyState icon={Ruler} title="لا توجد وحدات" />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {units.map((u) => (
            <li key={u.id} className="flex items-start justify-between gap-2 rounded-lg border bg-card p-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-lg font-bold">{u.name}</p>
                  {u.allow_decimal && <StatusBadge tone="info">يقبل كسور</StatusBadge>}
                  {!u.active && <StatusBadge tone="neutral">موقوفة</StatusBadge>}
                </div>
                <p className="text-sm text-muted-foreground">
                  {u.aliases.length ? `يُقرأ أيضاً: ${u.aliases.join("، ")}` : "بدون أسماء بديلة"}
                </p>
                <p className="text-sm text-muted-foreground">{u.used} مادة</p>
              </div>
              {canEdit && (
                <div className="flex gap-1">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`تعديل ${u.name}`}
                    onClick={() => setForm({ id: u.id, name: u.name, aliases: u.aliases.join("، "), allowDecimal: u.allow_decimal, active: u.active })}
                  >
                    <Pencil />
                  </Button>
                  {u.used === 0 && (
                    <Button size="icon-sm" variant="ghost" aria-label={`حذف ${u.name}`} onClick={() => setDel(u)}>
                      <Trash2 className="text-danger" />
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {form && (
        <FormSheet
          open
          onOpenChange={(o) => !o && setForm(null)}
          title={form.id ? `تعديل ${form.name}` : "إضافة وحدة"}
          pending={pending}
          onSubmit={() => run(() => saveUnitAction(form), "تم حفظ الوحدة", () => setForm(null))}
        >
          <Field id="u-name" label="اسم الوحدة" required>
            <Input id="u-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="كيس" />
          </Field>
          <Field id="u-alias" label="أسماء بديلة" hint="افصل بينها بفاصلة. مثال: بالكيس، أكياس">
            <Input id="u-alias" value={form.aliases} onChange={(e) => setForm({ ...form, aliases: e.target.value })} />
          </Field>
          <label className="flex min-h-12 items-center justify-between gap-3 rounded-md border px-3">
            <span>
              <span className="font-medium">يقبل كسور</span>
              <span className="block text-sm text-muted-foreground">مثل المتر: 4.6 متر. الحبة لا تقبل كسوراً.</span>
            </span>
            <Switch checked={form.allowDecimal} onCheckedChange={(a) => setForm({ ...form, allowDecimal: a })} />
          </label>
          <label className="flex min-h-12 items-center justify-between gap-3 rounded-md border px-3">
            <span className="font-medium">نشطة</span>
            <Switch checked={form.active} onCheckedChange={(a) => setForm({ ...form, active: a })} />
          </label>
        </FormSheet>
      )}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={`حذف وحدة ${del?.name ?? ""}؟`}
        confirmLabel="حذف الوحدة"
        pending={pending}
        onConfirm={() => del && run(() => deleteUnitAction(del.id), "تم حذف الوحدة", () => setDel(null))}
      />
    </div>
  );
}
