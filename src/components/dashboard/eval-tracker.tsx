"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import type { TrackedCycle } from "@/lib/data/eval-tracking";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const STAGES = [
  { label: "المرحلة الأولى", sub: "تقييم ذاتي" },
  { label: "تقييم المدير", sub: "" },
  { label: "المرحلة الثانية", sub: "تحديث الموظف" },
  { label: "النتيجة النهائية", sub: "" },
];

/** The four stages of one cycle with check marks (a stage is checked when everyone passed it). */
export function Stages({ cycle }: { cycle: TrackedCycle }) {
  return (
    <ol className="flex items-start justify-between gap-1">
      {STAGES.map((s, i) => {
        const passed = cycle.passed[i];
        const all = passed === cycle.total && cycle.total > 0;
        return (
          <li key={s.label} className="relative flex flex-1 flex-col items-center text-center">
            {i < STAGES.length - 1 && <span aria-hidden className="absolute top-3.5 start-1/2 h-0.5 w-full bg-border" />}
            <span className={cn("z-10 flex size-7 items-center justify-center rounded-full border-2 bg-card", all ? "border-success bg-success text-white" : passed ? "border-info text-info" : "border-border text-muted-foreground")}>
              {all ? <CheckCircle2 className="size-4" /> : <span className="text-xs font-bold">{formatNumber(passed)}</span>}
            </span>
            <span className="mt-1.5 text-[13px] leading-tight font-bold">{s.label}</span>
            {s.sub && <span className="text-xs text-muted-foreground">{s.sub}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Dashboard card: a small selector (short name or number) switches between ALL the open forms. */
export function EvalTracker({ cycles, title }: { cycles: TrackedCycle[]; title: string }) {
  const [sel, setSel] = useState(cycles[0]?.id);
  const cur = cycles.find((c) => c.id === sel) ?? cycles[0];
  return (
    <section aria-label={title} className="h-full space-y-2.5 rounded-xl border bg-card p-3 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold">{title}</h2>
        <Link href="/evaluations/tracking" className="text-sm font-medium text-primary">عرض الكل</Link>
      </div>
      {!cur ? (
        <p className="text-muted-foreground">لا توجد دورة تقييم مفتوحة.</p>
      ) : (
        <>
          {cycles.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="الفورمات">
              {cycles.map((c) => (
                <button key={c.id} type="button" role="tab" aria-selected={c.id === cur.id} title={c.name} onClick={() => setSel(c.id)}
                  className={cn("h-9 max-w-28 shrink-0 truncate rounded-full border px-3 text-sm font-medium", c.id === cur.id ? "border-primary bg-primary text-primary-foreground" : "bg-card")}>
                  {c.label}
                </button>
              ))}
            </div>
          )}
          <p className="truncate text-sm text-muted-foreground">{cur.name}</p>
          <Stages cycle={cur} />
        </>
      )}
    </section>
  );
}
