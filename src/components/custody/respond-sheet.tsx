"use client";

import { useState, useTransition } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { respondTransferAction } from "@/app/(app)/custody/actions";
import type { TaskLine } from "@/lib/data/transfers";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";

export type RespondDecision = "full" | "partial" | "reject";

/** Answer a pending transfer. Full is one tap on the card; partial and reject come here (check-list + note + photo). */
export async function respondFull(id: string, docNo: string) {
  const form = new FormData();
  form.set("id", id);
  form.set("decision", "full");
  const res = await respondTransferAction(form);
  if (!res.ok) {
    toast.error(res.error);
    return false;
  }
  toast.success(`تم تأكيد الاستلام ${docNo}`, {
    action: { label: "طباعة الإيصال", onClick: () => window.open(`/api/pdf/custody?transfer=${id}`, "_blank") },
    duration: 10000,
  });
  return true;
}

export function RespondSheet({
  transfer,
  decision,
  onClose,
}: {
  transfer: { id: string; docNo: string; lines: TaskLine[] };
  decision: "partial" | "reject";
  onClose: () => void;
}) {
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(transfer.lines.map((l) => [l.id, String(l.qty)])));
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const partial = decision === "partial";

  function submit() {
    setError(null);
    if (!note.trim()) return setError(partial ? "اكتب ملاحظة تشرح النقص." : "اكتب سبب الرفض.");
    const lines = transfer.lines.map((l) => ({ line_id: l.id, qty_received: Number(qty[l.id] ?? l.qty) }));
    if (partial) {
      if (lines.some((l, i) => !(l.qty_received >= 0) || l.qty_received > transfer.lines[i].qty)) return setError("الكمية المستلمة لا تتجاوز المرسلة.");
      if (lines.every((l, i) => l.qty_received === transfer.lines[i].qty)) return setError("الكميات كاملة. استخدم «استلمت كاملاً».");
    }
    const form = new FormData();
    form.set("id", transfer.id);
    form.set("decision", partial && lines.every((l) => l.qty_received === 0) ? "reject" : decision);
    form.set("note", note.trim());
    form.set("lines", JSON.stringify(lines));
    if (photo) form.set("photo", photo);
    start(async () => {
      const res = await respondTransferAction(form);
      if (!res.ok) return setError(res.error);
      toast.success(res.data?.status === "rejected" ? "تم تسجيل الرفض وإبلاغ المدير." : `تم تسجيل الاستلام الجزئي ${res.data?.docNo ?? ""} وإبلاغ المدير بالنقص.`, {
        action: res.data?.status === "partial" ? { label: "طباعة الإيصال", onClick: () => window.open(`/api/pdf/custody?transfer=${transfer.id}`, "_blank") } : undefined,
        duration: 10000,
      });
      onClose();
    });
  }

  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={partial ? "استلام جزئي" : "رفض الاستلام"}
      description={partial ? "اكتب الكمية التي استلمتها فعلاً. الباقي يُسجَّل «فاقد قيد التحقيق» ويُبلَّغ به المدير." : "تبقى المواد عند المُسلِّم ويُبلَّغ المدير."}
      onSubmit={submit}
      pending={pending}
      submitLabel={partial ? "تأكيد الاستلام الجزئي" : "تأكيد الرفض"}
    >
      {partial && (
        <div className="space-y-3">
          {transfer.lines.map((l) => (
            <div key={l.id} className="rounded-lg border p-3">
              <p className="font-bold">{l.itemName}</p>
              <p className="text-sm text-muted-foreground">
                المرسل: {formatNumber(l.qty)} {l.unitName} · {CONDITION_UI[l.condition].label}
              </p>
              <Input
                className="mt-2"
                type="number"
                inputMode="decimal"
                min={0}
                max={l.qty}
                step="any"
                aria-label={`الكمية المستلمة من ${l.itemName}`}
                value={qty[l.id] ?? ""}
                onChange={(e) => setQty((p) => ({ ...p, [l.id]: e.target.value }))}
              />
            </div>
          ))}
        </div>
      )}
      <Field label="ملاحظة" required error={null}>
        <Textarea rows={3} aria-label="ملاحظة" value={note} onChange={(e) => setNote(e.target.value)} placeholder={partial ? "مثال: ناقص كرتونتين" : "مثال: المواد تالفة"} />
      </Field>
      <Field label="صورة (اختياري)" hint="تُحفظ كدليل مع الإبلاغ.">
        <label className="flex h-12 cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 text-base text-muted-foreground hover:bg-muted">
          <Camera className="size-5" />
          <span className="truncate">{photo ? photo.name : "التقاط أو اختيار صورة"}</span>
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        </label>
      </Field>
      {error && (
        <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
          {error}
        </p>
      )}
    </FormSheet>
  );
}
