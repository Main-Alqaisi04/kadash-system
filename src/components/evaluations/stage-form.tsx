"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { submitStageAction } from "@/app/(app)/evaluations/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { scaleMax, type Scale } from "@/lib/evaluations";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

/** Rate every item (0–10 buttons, or 1–5 stars), add a comment, send. Sending is final for the stage. */
export function StageForm({ evaluationId, scale, criteria, title, submitLabel }: { evaluationId: string; scale: Scale; criteria: { id: string; label: string; weight: number }[]; title: string; submitLabel: string }) {
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");
  const [pending, run] = useAction();
  const router = useRouter();
  const max = scaleMax(scale);
  const values = scale === "stars5" ? [1, 2, 3, 4, 5] : Array.from({ length: 11 }, (_, i) => i);
  const done = criteria.every((c) => scores[c.id] != null);
  const totalW = criteria.reduce((a, c) => a + c.weight, 0);
  const live = done ? Math.round((criteria.reduce((a, c) => a + scores[c.id] * c.weight, 0) / totalW) * 100) / 100 : null;

  return (
    <form
      className="space-y-4 rounded-lg border-2 border-info bg-card p-4"
      data-stage-form
      onSubmit={(e) => {
        e.preventDefault();
        if (!done) return;
        run(() => submitStageAction(evaluationId, scores, comment), "تم إرسال التقييم ✓", () => router.refresh());
      }}
    >
      <h2 className="text-lg font-bold">{title}</h2>
      {criteria.map((c) => (
        <fieldset key={c.id} className="space-y-2">
          <legend className="text-base font-medium">{c.label}</legend>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={c.label}>
            {values.map((v) => {
              const on = scores[c.id] === v;
              const lit = scale === "stars5" && scores[c.id] != null && v <= scores[c.id];
              return (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`${c.label}: ${v}`}
                  data-score={v}
                  onClick={() => setScores((p) => ({ ...p, [c.id]: v }))}
                  className={cn(
                    "flex size-12 items-center justify-center rounded-lg border text-base font-bold",
                    scale === "stars5" ? (lit ? "border-warning bg-warning/15 text-warning" : "text-muted-foreground") : on ? "border-success bg-success text-success-foreground" : "bg-background",
                  )}
                >
                  {scale === "stars5" ? <Star className={cn("size-6", lit && "fill-current")} /> : v}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      <div>
        <label className="mb-1 block text-base font-medium" htmlFor="eval-comment">
          ملاحظات (اختياري)
        </label>
        <Textarea id="eval-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="success" disabled={!done || pending}>
          {pending ? "جارٍ الإرسال…" : submitLabel}
        </Button>
        <span className="text-muted-foreground" aria-live="polite">
          {done ? `النتيجة الحسابية: ${live} من ${max}` : "قيّم كل البنود لتفعيل الإرسال"}
        </span>
      </div>
    </form>
  );
}
