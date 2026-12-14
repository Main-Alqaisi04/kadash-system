"use client";

import { useState } from "react";
import Link from "next/link";
import { Camera, Check, PlayCircle } from "lucide-react";
import { StatusBadge, stripeClass } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { completeTicketAction, startTicketAction, uploadJobPhotosAction } from "@/app/(app)/maintenance/actions";
import { LinePicker, newLine, type PickLine, type PickOption } from "@/components/custody/line-picker";
import type { TicketRow } from "@/lib/data/maintenance";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

const STEPS = ["وصلت وبدأت", "صور قبل", "صور بعد + وصف", "تمت الصيانة"];

function PhotoStep({ id, kind, label, count }: { id: string; kind: "before" | "after"; label: string; count: number }) {
  const [pending, run] = useAction();
  return (
    <div className="space-y-1.5">
      <p className="font-bold">
        {label} {count > 0 ? <span className="text-success">✓ ({count})</span> : <span className="text-danger">(إلزامية)</span>}
      </p>
      <label className={cn("flex h-12 cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 text-base text-muted-foreground hover:bg-muted", pending && "opacity-60")}>
        <Camera className="size-5" />
        <span>{pending ? "جارٍ الرفع…" : "التقاط أو اختيار صور"}</span>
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
            const fd = new FormData();
            fd.set("id", id);
            fd.set("kind", kind);
            files.forEach((f) => fd.append("photos", f));
            run(() => uploadJobPhotosAction(fd), "تم رفع الصور ✓");
          }}
        />
      </label>
    </div>
  );
}

/** The technician's task in four steps. It stays on the list until "تمت الصيانة" (before and after photos required). */
export function JobCard({ ticket: t, before, after, options }: { ticket: TicketRow; before: number; after: number; options: PickOption[] }) {
  const [summary, setSummary] = useState("");
  const [lines, setLines] = useState<PickLine[]>([newLine()]);
  const [pending, run] = useAction();
  const started = t.status === "in_progress";
  const step = !started ? 0 : before === 0 ? 1 : after === 0 || !summary.trim() ? 2 : 3;
  const ready = started && before > 0 && after > 0 && summary.trim() !== "";

  return (
    <article className={cn("rounded-lg border border-s-4 bg-card p-4 shadow-card", stripeClass[t.late ? "danger" : "warning"])} data-job={t.ticketNo}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <StatusBadge tone={started ? "warning" : "info"}>{started ? "قيد التنفيذ" : "بانتظار الوصول"}</StatusBadge>
          {t.late && <StatusBadge tone="danger">متأخر</StatusBadge>}
        </div>
        <Link href={`/maintenance/${t.id}`} className="text-sm text-primary underline">
          {t.ticketNo}
        </Link>
      </div>
      <h3 className="mt-2 text-lg font-bold">
        {t.problemType} · {t.projectName ?? "—"}
        {t.apartmentNo ? ` · شقة ${t.apartmentNo}` : ""}
      </h3>
      {t.address && <p className="text-sm text-muted-foreground">{t.address}</p>}
      <p className="mt-1">{t.description}</p>
      {t.managerNotes && <p className="mt-1 rounded-md bg-info/10 p-2 text-sm">تعليمات المدير: {t.managerNotes}</p>}

      <ol className="mt-3 grid grid-cols-4 gap-1 text-center text-xs">
        {STEPS.map((s, i) => (
          <li key={s} className={cn("rounded-md border px-1 py-2", i < step ? "border-success bg-success/10 text-success" : i === step ? "border-primary font-bold" : "text-muted-foreground")}>
            {i < step ? <Check className="mx-auto size-4" aria-hidden /> : i + 1}
            <br />
            {s}
          </li>
        ))}
      </ol>

      {!started ? (
        <Button variant="success" className="mt-4 w-full" disabled={pending} onClick={() => run(() => startTicketAction(t.id), "بدأت الصيانة ✓")}>
          <PlayCircle className="size-5" />
          وصلت وبدأت الصيانة
        </Button>
      ) : (
        <div className="mt-4 space-y-4">
          <PhotoStep id={t.id} kind="before" label="صور قبل" count={before} />
          <PhotoStep id={t.id} kind="after" label="صور بعد" count={after} />
          <div className="space-y-1.5">
            <p className="font-bold">وصف ما أُنجز</p>
            <Textarea rows={3} aria-label="وصف ما أُنجز" value={summary} onChange={(e) => setSummary(e.target.value)} />
          </div>
          {options.length > 0 && (
            <div className="space-y-1.5">
              <p className="font-bold">المواد المستخدمة (تُخصم من عهدتك)</p>
              <LinePicker options={options} lines={lines} onChange={setLines} fromBalance addLabel="إضافة مادة" />
            </div>
          )}
          <Button
            variant="success"
            className="w-full"
            disabled={pending || !ready}
            onClick={() =>
              run(
                () => completeTicketAction(t.id, summary, lines.map((l) => ({ itemId: l.itemId, condition: l.condition, qty: l.qty }))),
                "تمت الصيانة ✓ وأُبلغ المدير.",
              )
            }
          >
            <Check className="size-5" />
            تمت الصيانة
          </Button>
          {!ready && <p className="text-sm text-muted-foreground">أضف صور قبل وبعد ووصفاً لما أُنجز لتظهر «تمت الصيانة».</p>}
        </div>
      )}
    </article>
  );
}
