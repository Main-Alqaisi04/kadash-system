"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/components/common/form-sheet";
import { newLine, selectClass, type PickLine, type PickOption } from "@/components/custody/line-picker";
import { ItemPicker } from "@/components/custody/item-picker";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { receiveGoodsAction } from "@/app/(app)/custody/actions";

/** Receive goods into a warehouse from a supplier. The keeper counts what actually arrived (check-list: count, condition). */
export function ReceiveForm({
  warehouses,
  suppliers,
  options,
}: {
  warehouses: { id: string; name: string }[];
  suppliers: { id: string; name: string }[];
  options: PickOption[];
}) {
  const [warehouse, setWarehouse] = useState(warehouses[0]?.id ?? "");
  const [party, setParty] = useState("");
  const [lines, setLines] = useState<PickLine[]>([newLine()]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-4 rounded-lg border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await receiveGoodsAction({ warehouseId: warehouse, partyId: party || null, lines: lines.map((l) => ({ itemId: l.itemId, condition: l.condition, qty: l.qty })), notes });
          if (!res.ok) return setError(res.error);
          toast.success(`تم استلام البضاعة ${res.data?.docNo ?? ""}`, {
            action: { label: "طباعة الإيصال", onClick: () => window.open(`/api/pdf/custody?transfer=${res.data?.id}`, "_blank") },
            duration: 10000,
          });
          setLines([newLine()]);
          setNotes("");
          setParty("");
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="المستودع" required>
          <select className={selectClass} value={warehouse} onChange={(e) => setWarehouse(e.target.value)} aria-label="المستودع">
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="الجهة المسلِّمة (المورد)">
          <select className={selectClass} value={party} onChange={(e) => setParty(e.target.value)} aria-label="المورد">
            <option value="">بدون / غير محدد</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="ما استلمته فعلاً" required hint="اكتب العدد الذي عددته بنفسك والحالة.">
        <ItemPicker options={options} lines={lines} onChange={setLines} fromBalance={false} />
      </Field>
      <Field label="ملاحظة">
        <Textarea rows={2} aria-label="ملاحظة" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {error && (
        <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
          {error}
        </p>
      )}
      <Button type="submit" variant="success" className="w-full" disabled={pending || !warehouse}>
        {pending ? "جارٍ الحفظ…" : "استلمت البضاعة"}
      </Button>
    </form>
  );
}
