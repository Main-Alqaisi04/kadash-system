"use client";

import { useState } from "react";
import { PackagePlus } from "lucide-react";
import { toast } from "sonner";
import { createPendingItemAction, listUnitsAction } from "@/app/(app)/custody/actions";
import { Field } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { selectClass, type PickOption } from "./line-picker";

/**
 * «مادة جديدة» (FIXES_R1 89): an item that is not registered yet is created on the spot (name, unit, type). It is flagged
 * «بانتظار مراجعة» and the admin sees it in «بدها إجراء منك» to rename it, merge it or set its group; the operation goes on normally.
 */
export function NewItemButton({ initialName = "", onCreated }: { initialName?: string; onCreated: (o: PickOption) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initialName);
  const [units, setUnits] = useState<{ id: string; name: string; decimal: boolean }[]>([]);
  const [unit, setUnit] = useState("");
  const [cls, setCls] = useState<"tool" | "consumable">("tool");
  const [pending, setPending] = useState(false);

  async function show() {
    setName(initialName);
    setOpen(true);
    if (!units.length) {
      const r = await listUnitsAction();
      if (r.ok && r.data) {
        setUnits(r.data);
        setUnit(r.data.find((u) => u.name === "حبة")?.id ?? r.data[0]?.id ?? "");
      }
    }
  }
  async function save() {
    setPending(true);
    const res = await createPendingItemAction({ name, unitId: unit, itemClass: cls });
    setPending(false);
    if (!res.ok) return void toast.error(res.error);
    const u = units.find((x) => x.id === unit);
    onCreated({ itemId: res.data as string, name: `${name.trim()} (جديدة)`, unit: u?.name ?? "", decimal: !!u?.decimal, itemClass: cls, group: "مواد جديدة", balances: {} });
    toast.success("أُضيفت المادة وستُراجع من الأدمن ✓");
    setOpen(false);
  }
  return (
    <>
      <Button type="button" variant="outline" className="w-full" onClick={show}>
        <PackagePlus />
        مادة جديدة (غير موجودة في القائمة)
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>مادة جديدة</DialogTitle>
            <DialogDescription>تُضاف بعلامة «جديدة – بحاجة مراجعة» ويراجعها الأدمن لاحقاً.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="اسم المادة" required>
              <Input aria-label="اسم المادة" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="النوع">
              <div role="radiogroup" aria-label="النوع" className="grid grid-cols-2 gap-2">
                {([["tool", "عدة"], ["consumable", "مواد"]] as const).map(([k, t]) => (
                  <button key={k} type="button" role="radio" aria-checked={cls === k} onClick={() => setCls(k)} className={cn("h-12 rounded-lg border-2 font-bold", cls === k ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}>
                    {t}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="الوحدة">
              <select className={selectClass} aria-label="الوحدة" value={unit} onChange={(e) => setUnit(e.target.value)}>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </Field>
            <Button type="button" variant="success" size="block" disabled={pending || !name.trim() || !unit} onClick={save}>
              {pending ? "جارٍ الحفظ…" : "إضافة المادة"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
