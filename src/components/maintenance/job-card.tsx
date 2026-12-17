"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, Camera, Check, MapPin, Phone, PlayCircle } from "lucide-react";
import { FlowFooter, Stepper } from "@/components/common/kit";
import { StatusBadge } from "@/components/common/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SignaturePad } from "./signature-pad";
import { completeTicketAction, startTicketAction, uploadJobPhotosAction, uploadSignatureAction } from "@/app/(app)/maintenance/actions";
import { newLine, type PickLine, type PickOption } from "@/components/custody/line-picker";
import { ItemPicker } from "@/components/custody/item-picker";
import type { TicketRow } from "@/lib/data/maintenance";
import { prepareImage } from "@/lib/image";
import { formatTime } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

/** One photo tile (before / after): camera icon, label, and a thumbnail once a photo is taken. */
function PhotoTile({ id, kind, label, count }: { id: string; kind: "before" | "after"; label: string; count: number }) {
  const [pending, run] = useAction();
  const [thumb, setThumb] = useState<string | null>(null);
  return (
    <label
      className={cn(
        "relative flex min-h-24 cursor-pointer items-stretch overflow-hidden rounded-xl border bg-card text-base shadow-card hover:bg-muted",
        count === 0 && "border-dashed",
        count > 0 && "border-success/50",
        pending && "opacity-60",
      )}
    >
      <span className="flex flex-1 flex-col items-center justify-center gap-1 p-2 text-center font-medium">
        <Camera className={cn("size-6", count > 0 ? "text-success" : "text-muted-foreground")} />
        <span>{pending ? "جارٍ الرفع…" : label}</span>
        {count > 0 ? <span className="text-sm text-success">✓ ({count})</span> : <span className="text-sm text-muted-foreground">اختيارية</span>}
      </span>
      {thumb && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb} alt="" className="w-20 shrink-0 object-cover" />
      )}
      <input
        type="file"
        accept="image/*"
        multiple
        capture="environment"
        aria-label={label}
        className="sr-only"
        disabled={pending}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (!files.length) return;
          setThumb(URL.createObjectURL(files[0]));
          run(async () => {
            const fd = new FormData();
            fd.set("id", id);
            fd.set("kind", kind);
            for (const f of files) {
              const p = await prepareImage(f);
              fd.append("photos", p.photo);
              fd.append("thumbs", p.thumb);
            }
            return uploadJobPhotosAction(fd);
          }, "تم رفع الصور ✓");
        }}
      />
    </label>
  );
}

/**
 * The technician's task (design-refs/01): a task card with a yellow strip, then a numbered stepper
 * (1 الوصول، 2 المواد، 3 الصور قبل/بعد، 4 التقرير) and one wide green finish button.
 * It stays on the list until finished (before and after photos required).
 */
export function JobCard({ ticket: t, before, after, options }: { ticket: TicketRow; before: number; after: number; options: PickOption[] }) {
  const [summary, setSummary] = useState("");
  const [sig, setSig] = useState<Blob | null>(null);
  const [skip, setSkip] = useState(false);
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<PickLine[]>([newLine()]);
  const [pending, run] = useAction();
  const started = t.status === "in_progress";
  // one tap to finish: the photos and the report are optional; the customer signs or the reason for no signature is written
  const ready = started && (!!sig || (skip && reason.trim() !== ""));
  // the customer's own map link when he gave one, else a search by project / apartment / address
  const mapHref = t.locationUrl ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([t.outside ? "" : t.projectName, t.apartmentNo ? `شقة ${t.apartmentNo}` : "", t.address].filter(Boolean).join(" "))}`;

  return (
    <article className="space-y-4" data-job={t.ticketNo}>
      <section className={cn("overflow-hidden rounded-xl border shadow-card", t.late ? "border-danger/50" : "border-warning/60")}>
        <header className={cn("flex items-center gap-2 px-4 py-2 font-bold", t.late ? "bg-danger/12 text-danger" : "bg-warning/18 text-[color-mix(in_oklch,var(--warning),black_30%)]")}>
          <Bell className="size-5" />
          <span className="flex-1">{started ? "مهمة صيانة جارية - معلقة" : "مهمة صيانة بانتظار الوصول"}</span>
          <Link href={`/maintenance/${t.id}`} className="text-sm font-normal underline">
            {t.ticketNo}
          </Link>
        </header>
        <div className="space-y-2 bg-card p-4">
          <h3 className="text-xl font-bold leading-snug">
            {t.apartmentNo ? `شقة ${t.apartmentNo}` : (t.address ?? "موقع الصيانة")}
            {t.projectName ? ` - ${t.projectName}` : ""}
          </h3>
          <p className="flex flex-wrap items-center gap-2 text-[17px]">
            <span>
              {t.requesterName ? `${t.requesterName} - ` : ""}طلب صيانة {t.problemType}
            </span>
            {t.priority === "urgent" && <StatusBadge tone="danger">عاجل</StatusBadge>}
            {t.late && <StatusBadge tone="danger">متأخر</StatusBadge>}
          </p>
          {t.description && <p className="text-muted-foreground">{t.description}</p>}
          <div className="grid grid-cols-2 gap-2 pt-1">
            {t.requesterPhone ? (
              <a href={`tel:${t.requesterPhone.replace(/[^\d+]/g, "")}`} className={buttonVariants({ variant: "outline", className: "w-full" })}><Phone className="size-5" />اتصل بالزبون</a>
            ) : (
              <span className={buttonVariants({ variant: "outline", className: "w-full opacity-50" })}><Phone className="size-5" />لا رقم</span>
            )}
            <a href={mapHref} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", className: "w-full" })}><MapPin className="size-5" />افتح الخريطة</a>
          </div>
          {t.managerNotes && (
            <p className="pt-1">
              <b>ملاحظة المدير:</b>
              <br />
              {t.managerNotes}
            </p>
          )}
        </div>
      </section>

      <Stepper
        steps={[
          {
            title: "الوصول للموقع",
            done: started,
            time: t.arrivedAt ? formatTime(t.arrivedAt) : null,
            children: started ? (
              <p className="flex h-12 items-center justify-center gap-2 rounded-lg border border-success/50 bg-success/10 font-medium text-success">
                تم الوصول وبدء الصيانة <Check className="size-5" />
              </p>
            ) : (
              <Button variant="success" className="w-full" disabled={pending} onClick={() => run(() => startTicketAction(t.id), "بدأت الصيانة ✓")}>
                <PlayCircle className="size-5" />
                وصلت وبدأت الصيانة
              </Button>
            ),
          },
          {
            title: "المواد المستخدمة",
            children: started ? (
              <div className="space-y-2 rounded-xl border bg-card p-3">
                {options.length > 0 ? (
                  <ItemPicker options={options} lines={lines} onChange={setLines} fromBalance addLabel="إضافة مادة" />
                ) : (
                  <p className="text-muted-foreground">لا توجد مواد في عهدتك.</p>
                )}
                <Link href="/requests" className={buttonVariants({ variant: "secondary", className: "w-full" })}>
                  طلب مواد إضافية من المستودع
                </Link>
              </div>
            ) : null,
          },
          {
            title: "صور قبل / بعد (اختيارية)",
            done: before > 0 && after > 0,
            children: started ? (
              <div className="grid grid-cols-2 gap-2">
                <PhotoTile id={t.id} kind="before" label="صورة قبل الإصلاح" count={before} />
                <PhotoTile id={t.id} kind="after" label="صورة بعد الإصلاح" count={after} />
              </div>
            ) : null,
          },
          {
            title: "ملاحظة (اختيارية)",
            children: started ? (
              <Textarea rows={2} aria-label="وصف ما أُنجز" placeholder="اكتب ما أُنجز…" value={summary} onChange={(e) => setSummary(e.target.value)} />
            ) : null,
          },
          {
            title: "توقيع الزبون",
            done: !!sig,
            children: started ? (
              <div className="space-y-2 rounded-xl border bg-card p-3">
                {!skip && <SignaturePad onChange={setSig} />}
                <label className="flex min-h-10 items-center gap-2 text-base">
                  <input type="checkbox" className="size-5" checked={skip} onChange={(e) => { setSkip(e.target.checked); setSig(null); }} />
                  لا يمكن التوقيع الآن
                </label>
                {skip && <Textarea rows={2} aria-label="سبب عدم التوقيع" placeholder="السبب: الزبون غير موجود…" value={reason} onChange={(e) => setReason(e.target.value)} />}
              </div>
            ) : null,
          },
        ]}
      />

      {started && (
        <FlowFooter hint={ready ? "سيُرسل الإشعار فوراً للمدير والأدمن لتوليد رابط تقييم الزبون." : "خذ توقيع الزبون أو اكتب سبب عدم التوقيع ثم اضغط «خلصت»."}>
          <Button
            variant="success"
            className="h-14 text-lg"
            disabled={pending || !ready}
            onClick={() =>
              run(
                async () => {
                  if (sig) {
                    const fd = new FormData();
                    fd.set("id", t.id);
                    fd.set("signature", new File([sig], "signature.png", { type: "image/png" }));
                    const up = await uploadSignatureAction(fd);
                    if (!up.ok) return up;
                  }
                  return completeTicketAction(t.id, summary, lines.map((l) => ({ itemId: l.itemId, condition: l.condition, qty: l.qty })), skip ? reason : "");
                },
                "تمت الصيانة ✓ وأُبلغ المدير.",
              )
            }
          >
            خلصت - إنهاء الصيانة
            <Check className="size-5" />
          </Button>
        </FlowFooter>
      )}
    </article>
  );
}
