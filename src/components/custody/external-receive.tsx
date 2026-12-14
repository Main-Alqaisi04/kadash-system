"use client";

import { useState } from "react";
import { PackagePlus, Plus } from "lucide-react";
import { createPendingItemAction, receiveExternalAction } from "@/app/(app)/custody/actions";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAction } from "@/lib/use-action";
import { ItemPicker } from "./item-picker";
import { newLine, selectClass, type PickLine, type PickOption } from "./line-picker";

export type ExternalParty = { id: string; name: string; kind: string };
export type UnitOption = { id: string; name: string };

/** V2 B4: "استلمت من جهة خارجية": goods from a supplier/contractor into my own custody, no approval; the admin is told. */
export function ExternalReceive({ parties, options, units }: { parties: ExternalParty[]; options: PickOption[]; units: UnitOption[] }) {
  const [open, setOpen] = useState(false);
  const [party, setParty] = useState("");
  const [lines, setLines] = useState<PickLine[]>([newLine()]);
  const [notes, setNotes] = useState("");
  const [extra, setExtra] = useState<PickOption[]>([]);
  const [adding, setAdding] = useState(false);
  const [nName, setNName] = useState("");
  const [nUnit, setNUnit] = useState(units[0]?.id ?? "");
  const [pending, run] = useAction();

  async function addNew() {
    const res = await createPendingItemAction({ name: nName, unitId: nUnit, itemClass: "consumable" });
    return res;
  }

  return (
    <>
      <Button variant="outline" className="w-full md:w-auto" onClick={() => setOpen(true)}>
        <PackagePlus className="size-5" />
        استلمت من جهة خارجية
      </Button>
      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="استلمت من جهة خارجية"
        description="مورّد أو مقاول سلّمك مواد مباشرة. تُسجَّل في عهدتك فوراً بلا اعتماد، ويصل الأدمن إشعار."
        pending={pending}
        submitLabel="تأكيد الاستلام"
        onSubmit={() =>
          run(() => receiveExternalAction({ partyId: party, lines, notes }), (d) => `تم تسجيل الاستلام ${d?.docNo ?? ""} في عهدتك ✓`, () => {
            setOpen(false);
            setLines([newLine()]);
            setNotes("");
          })
        }
      >
        <Field label="الجهة" required>
          <select className={selectClass} value={party} onChange={(e) => setParty(e.target.value)} aria-label="الجهة الخارجية">
            <option value="">اختر الجهة…</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </Field>
        <Field label="المواد" required>
          <ItemPicker options={[...options, ...extra]} lines={lines} onChange={setLines} fromBalance={false} />
        </Field>
        <div className="space-y-2 rounded-lg border border-dashed p-3">
          {!adding ? (
            <Button type="button" variant="outline" onClick={() => setAdding(true)}>
              <Plus className="size-5" />
              المادة غير موجودة؟ أضفها الآن
            </Button>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">تُضاف بعلامة «مادة جديدة — بانتظار مراجعة الأدمن».</p>
              <Input aria-label="اسم المادة الجديدة" placeholder="اسم المادة" value={nName} onChange={(e) => setNName(e.target.value)} />
              <select className={selectClass} aria-label="وحدة المادة الجديدة" value={nUnit} onChange={(e) => setNUnit(e.target.value)}>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
              <Button
                type="button"
                disabled={pending || !nName.trim()}
                onClick={() =>
                  run(addNew, "أُضيفت المادة وهي بانتظار مراجعة الأدمن ✓", (id) => {
                    if (!id) return;
                    const unit = units.find((u) => u.id === nUnit)?.name ?? "";
                    const o: PickOption = { itemId: id, name: `${nName.trim()} — مادة جديدة بانتظار مراجعة الأدمن`, unit, itemClass: "consumable", group: "مواد جديدة" };
                    setExtra((x) => [...x, o]);
                    setLines((ls) => [...ls.filter((l) => l.itemId), { ...newLine(), itemId: id, qty: "1" }]);
                    setNName("");
                    setAdding(false);
                  })
                }
              >
                إضافة المادة
              </Button>
            </>
          )}
        </div>
        <Field label="ملاحظات">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="رقم فاتورة، اسم المندوب…" />
        </Field>
      </FormSheet>
    </>
  );
}
