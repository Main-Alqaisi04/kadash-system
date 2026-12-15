"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, TriangleAlert, Wrench } from "lucide-react";
import { toast } from "sonner";
import { QtyStepper } from "@/components/common/qty-stepper";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createIncidentAction } from "@/app/(app)/report/actions";
import { prepareImage } from "@/lib/image";
import { cn } from "@/lib/utils";

const REASONS = ["لا تعمل", "مكسورة", "سقطت", "ناقصة قطعة", "أخرى"];

/**
 * V3 R1-H: wherever tools are confirmed (receipt, delivery) the person is asked "هل تأكدت إذا في عدة تالفة؟".
 * "بلّغ عن تلف" opens the camera and files a damaged-item report in one short sheet.
 */
export function ToolCheck({ tools }: { tools: { itemId: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState(tools[0]?.itemId ?? "");
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  if (!tools.length) return null;

  function submit() {
    setError(null);
    if (!item) return setError("اختر العدة.");
    if (!reason) return setError("اختر سبب التلف.");
    if (!photo) return setError("التقط صورة للتالف.");
    start(async () => {
      const p = await prepareImage(photo);
      const form = new FormData();
      form.set("kind", "damaged");
      form.set("item", item);
      form.set("qty", String(qty));
      form.set("reason", reason);
      form.set("date", new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Amman" }).format(new Date()));
      form.set("photo", p.photo);
      form.set("thumb", p.thumb);
      const res = await createIncidentAction(form);
      if (!res.ok) return setError(res.error);
      toast.success(`تم إرسال بلاغ التلف ${res.data?.docNo ?? ""} ✓`);
      setOpen(false);
      setPhoto(null);
      setReason("");
      setQty(1);
    });
  }

  return (
    <>
      <section className="flex flex-col gap-3 rounded-xl border-2 border-warning bg-warning/10 p-4" data-testid="tool-check">
        <p className="flex items-center gap-2 text-lg font-bold">
          <Wrench className="size-5 shrink-0" aria-hidden />
          هل تأكدت إذا في عدة تالفة؟
        </p>
        <Button type="button" variant="danger" size="block" onClick={() => setOpen(true)}>
          <TriangleAlert />
          بلّغ عن تلف
        </Button>
      </section>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>بلاغ عن عدة تالفة</DialogTitle>
            <DialogDescription>اختر العدة، ثم سبب التلف، ثم التقط صورة.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {tools.length > 1 && (
              <div className="grid gap-2" role="radiogroup" aria-label="العدة">
                {tools.map((t) => (
                  <button key={t.itemId} type="button" role="radio" aria-checked={item === t.itemId} onClick={() => setItem(t.itemId)}
                    className={cn("min-h-12 rounded-lg border-2 px-3 text-start font-bold", item === t.itemId ? "border-danger bg-danger/10" : "bg-card hover:bg-muted")}>
                    {t.name}
                  </button>
                ))}
              </div>
            )}
            {tools.length === 1 && <p className="text-lg font-bold">{tools[0].name}</p>}
            <QtyStepper label="عدد القطع التالفة" value={qty} min={1} onChange={setQty} />
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="سبب التلف">
              {REASONS.map((r) => (
                <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => setReason(r)}
                  className={cn("h-12 rounded-full border-2 px-4 font-medium", reason === r ? "border-danger bg-danger/10 text-danger" : "bg-card hover:bg-muted")}>
                  {r}
                </button>
              ))}
            </div>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" aria-label="صورة التلف" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            <Button type="button" variant="outline" size="block" onClick={() => fileRef.current?.click()}>
              <Camera />
              {photo ? "تغيير الصورة" : "التقط صورة"}
            </Button>
            {photo && <p className="text-sm text-success">✓ {photo.name}</p>}
            {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
            <Button type="button" variant="danger" size="block" disabled={pending} onClick={submit}>
              {pending ? "جارٍ الإرسال…" : "إرسال البلاغ"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
