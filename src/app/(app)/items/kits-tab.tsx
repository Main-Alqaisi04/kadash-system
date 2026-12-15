"use client";

import { useMemo, useState } from "react";
import { Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { EmptyState } from "@/components/common/states";
import { ItemPicker } from "@/components/custody/item-picker";
import { newLine, type PickLine, type PickOption } from "@/components/custody/line-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Kit } from "@/lib/data/picker";
import type { ItemRow } from "@/lib/data/items";
import { formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { deleteKitAction, saveKitAction } from "./actions";

/** V3 R1-E.24: the admin builds a named list (e.g. "طقم حمام"); anyone adds it to a basket in one tap. */
export function KitsTab({ kits, items, isAdmin }: { kits: Kit[]; items: ItemRow[]; isAdmin: boolean }) {
  const options = useMemo<PickOption[]>(
    () => items.filter((i) => i.active).map((i) => ({ itemId: i.id, name: i.name, unit: i.unitName, group: i.category ?? undefined, itemClass: i.itemClass })),
    [items],
  );
  const nameOf = (id: string) => items.find((i) => i.id === id)?.name ?? "—";
  const [form, setForm] = useState<{ id?: string; name: string; lines: PickLine[] } | null>(null);
  const [del, setDel] = useState<Kit | null>(null);
  const [pending, run] = useAction();
  const open = (k?: Kit) =>
    setForm(k ? { id: k.id, name: k.name, lines: k.lines.map((l) => ({ ...newLine(), itemId: l.itemId, qty: String(l.qty), condition: l.condition })) } : { name: "", lines: [newLine()] });

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">قائمة جاهزة = مجموعة مواد بكمياتها (مثل «طقم حمام»). يضيفها أي موظف إلى سلته بلمسة واحدة ثم يعدّل الكميات.</p>
      {isAdmin && (
        <Button onClick={() => open()}>
          <Plus />
          قائمة جديدة
        </Button>
      )}
      {!kits.length ? (
        <EmptyState icon={Layers} title="لا توجد قوائم جاهزة" description={isAdmin ? "أنشئ أول قائمة بزر «قائمة جديدة»." : undefined} />
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {kits.map((k) => (
            <li key={k.id} className="rounded-lg border bg-card p-3">
              <div className="flex items-center gap-2">
                <p className="flex-1 font-bold">{k.name}<span className="block text-sm font-normal text-muted-foreground">{formatNumber(k.lines.length)} صنف</span></p>
                {isAdmin && (
                  <>
                    <Button variant="outline" size="icon" aria-label={`تعديل ${k.name}`} onClick={() => open(k)}><Pencil /></Button>
                    <Button variant="outline" size="icon" aria-label={`حذف ${k.name}`} onClick={() => setDel(k)}><Trash2 className="text-danger" /></Button>
                  </>
                )}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{k.lines.map((l) => `${nameOf(l.itemId)} ×${formatNumber(l.qty)}`).join("، ")}</p>
            </li>
          ))}
        </ul>
      )}
      {form && (
        <FormSheet
          open
          onOpenChange={(o) => !o && setForm(null)}
          title={form.id ? `تعديل ${form.name}` : "قائمة جاهزة جديدة"}
          pending={pending}
          onSubmit={() => run(() => saveKitAction({ id: form.id, name: form.name, lines: form.lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, qty: l.qty, condition: l.condition as "new" | "used" | "damaged" })) }), "تم حفظ القائمة ✓", () => setForm(null))}
        >
          <Field id="kit-name" label="اسم القائمة" required>
            <Input id="kit-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: طقم حمام" />
          </Field>
          <ItemPicker options={options} lines={form.lines} onChange={(lines) => setForm({ ...form, lines })} fromBalance={false} />
        </FormSheet>
      )}
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title={`حذف القائمة ${del?.name ?? ""}؟`} confirmLabel="حذف القائمة" pending={pending}
        onConfirm={() => del && run(() => deleteKitAction(del.id), "تم حذف القائمة", () => setDel(null))} />
    </div>
  );
}
