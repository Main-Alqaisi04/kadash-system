"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/components/common/form-sheet";
import { newLine, selectClass, type PickLine, type PickOption } from "@/components/custody/line-picker";
import { ItemPicker } from "@/components/custody/item-picker";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { addSupplierAction, attachInvoiceAction, receiveGoodsAction } from "@/app/(app)/custody/actions";
import { PhotoField } from "@/components/common/photo-field";
import { prepareImage } from "@/lib/image";
import { Input } from "@/components/ui/input";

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
  const warehouse = warehouses[0]?.id ?? "";
  const [party, setParty] = useState("");
  const [list, setList] = useState(suppliers);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [photos, setPhotos] = useState<(File | null)[]>([null]);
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
          // invoice photos (compressed on the phone), one request each
          for (const f of photos.filter((x): x is File => !!x)) {
            const { photo, thumb } = await prepareImage(f);
            const fd = new FormData();
            fd.set("id", res.data!.id);
            fd.set("photo", photo);
            fd.set("thumb", thumb);
            await attachInvoiceAction(fd);
          }
          setPhotos([null]);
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
      <div className="grid gap-4">
        <Field label="الجهة المسلِّمة (المورد)">
          <select className={selectClass} value={party} onChange={(e) => setParty(e.target.value)} aria-label="المورد">
            <option value="">بدون / غير محدد</option>
            {list.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {adding ? (
            <div className="mt-2 flex gap-2">
              <Input aria-label="اسم المورّد الجديد" placeholder="اسم المورّد" value={newName} onChange={(e) => setNewName(e.target.value)} />
              <Button type="button" variant="success" onClick={async () => {
                const r = await addSupplierAction(newName);
                if (!r.ok) return void toast.error(r.error);
                setList((l) => (l.some((x) => x.id === r.data!.id) ? l : [...l, r.data!]));
                setParty(r.data!.id);
                setNewName("");
                setAdding(false);
                toast.success("أُضيف المورّد ✓");
              }}>إضافة</Button>
            </div>
          ) : (
            <button type="button" className="mt-1 min-h-10 text-sm font-medium text-primary" onClick={() => setAdding(true)}>+ مورّد جديد</button>
          )}
        </Field>
      </div>
      <Field label="ما استلمته فعلاً" required hint="اكتب العدد الذي عددته بنفسك والحالة.">
        <ItemPicker options={options} lines={lines} onChange={setLines} fromBalance={false} />
      </Field>
      <Field label="صور الفاتورة" hint="صورة أو أكثر (اختياري).">
        <div className="space-y-2">
          {photos.map((f, i) => (
            <PhotoField key={i} file={f} onChange={(nf) => setPhotos((p) => { const n = [...p]; n[i] = nf; return n.length < 5 && n.every((x) => x) ? [...n, null] : n; })} label="صوّر الفاتورة" ariaLabel={`صورة الفاتورة ${i + 1}`} />
          ))}
        </div>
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
