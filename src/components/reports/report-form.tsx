"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createIncidentAction } from "@/app/(app)/report/actions";
import { selectClass } from "@/components/custody/line-picker";
import type { ItemOption } from "@/lib/data/waste";
import { prepareImage } from "@/lib/image";

/** The quick report: kind, item, quantity, reason and a photo. Opens fast on a phone; one screen, one button. */
export function ReportForm({ items, photoRequired }: { items: ItemOption[]; photoRequired: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState<"damaged" | "lost">("damaged");
  const [item, setItem] = useState("");
  const [qty, setQty] = useState("1");
  const [shape, setShape] = useState("");
  const [size, setSize] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function pick(id: string) {
    setItem(id);
    const it = items.find((i) => i.id === id);
    if (it) {
      setShape(it.shape ?? "");
      setSize(it.size ?? "");
    }
  }

  function submit() {
    setError(null);
    if (!item) return setError("اختر المادة.");
    if (!(Number(qty) > 0)) return setError("الكمية يجب أن تكون أكبر من صفر.");
    if (!reason.trim()) return setError("اكتب سبب التلف أو الفقد.");
    if (photoRequired && !photo) return setError("أرفق صورة للبلاغ.");
    const form = new FormData();
    form.set("kind", kind);
    form.set("item", item);
    form.set("qty", qty);
    form.set("shape", shape);
    form.set("size", size);
    form.set("date", date);
    form.set("reason", reason);
    form.set("comment", comment);
    start(async () => {
      if (photo) {
        const p = await prepareImage(photo);
        form.set("photo", p.photo);
        form.set("thumb", p.thumb);
      }
      const res = await createIncidentAction(form);
      if (!res.ok) return setError(res.error);
      toast.success(`تم إرسال البلاغ ${res.data?.docNo ?? ""} وإبلاغ المدير والأدمن.`);
      router.push(`/reports/${res.data?.id}`);
    });
  }

  const unit = items.find((i) => i.id === item)?.unit;
  return (
    <form
      className="mx-auto max-w-xl space-y-4 rounded-lg border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="نوع البلاغ">
        {(
          [
            ["damaged", "مادة تالفة"],
            ["lost", "عدة / مادة مفقودة"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={`h-12 rounded-md border text-base font-bold ${kind === k ? "border-danger bg-danger/10 text-danger" : "hover:bg-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <Field label="المادة" required>
        <select className={selectClass} value={item} onChange={(e) => pick(e.target.value)} aria-label="المادة">
          <option value="">اختر المادة…</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label={`الكمية${unit ? ` (${unit})` : ""}`} required>
          <Input type="number" inputMode="decimal" min={0} step="any" aria-label="الكمية" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="الشكل">
          <Input aria-label="الشكل" value={shape} onChange={(e) => setShape(e.target.value)} />
        </Field>
        <Field label="الحجم">
          <Input aria-label="الحجم" value={size} onChange={(e) => setSize(e.target.value)} />
        </Field>
      </div>
      <Field label="تاريخ الحادثة">
        <Input type="date" aria-label="تاريخ الحادثة" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="السبب" required>
        <Input aria-label="السبب" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: سقطت من الطابق الثاني" />
      </Field>
      <Field label="ملاحظات">
        <Textarea rows={2} aria-label="ملاحظات" value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
      <Field label={photoRequired ? "صورة" : "صورة (اختياري)"} required={photoRequired}>
        <label className="flex h-12 cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 text-base text-muted-foreground hover:bg-muted">
          <Camera className="size-5" />
          <span className="truncate">{photo ? photo.name : "التقاط أو اختيار صورة"}</span>
          <input type="file" accept="image/*" capture="environment" aria-label="صورة البلاغ" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        </label>
      </Field>
      {error && (
        <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
          {error}
        </p>
      )}
      <Button type="submit" variant="danger" className="w-full" disabled={pending}>
        {pending ? "جارٍ الإرسال…" : "إرسال البلاغ"}
      </Button>
    </form>
  );
}
