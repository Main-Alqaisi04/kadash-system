import { Check, Circle } from "lucide-react";
import { StatusBadge } from "@/components/common/status-badge";
import { formatDate } from "@/lib/format";
import { COLOR_LABEL, COLOR_TONE, EVAL_STATUS_UI, STAGE_LABEL, STAGE_ORDER, scaleMax, scoreText, type EvalStatus, type Scale } from "@/lib/evaluations";
import type { Criterion, StageRow } from "@/lib/data/evaluations";
import { cn } from "@/lib/utils";

/** The four steps in order. Earlier steps stay visible (never erased); the open step is highlighted. */
export function StageTimeline({ stages, status, scale, criteria }: { stages: StageRow[]; status: EvalStatus; scale: Scale; criteria: Criterion[] }) {
  return (
    <ol className="space-y-3" aria-label="مراحل التقييم">
      {STAGE_ORDER.map((key) => {
        const s = stages.find((x) => x.stage === key);
        const current = status === key;
        return (
          <li key={key} className={cn("rounded-lg border bg-card p-4", current && "border-info ring-1 ring-info/40", !s && !current && "opacity-60")} data-stage={key} data-state={s ? "done" : current ? "current" : "later"}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold">
                {s ? <Check className="size-5 text-success" aria-hidden /> : <Circle className="size-5 text-muted-foreground" aria-hidden />}
                {STAGE_LABEL[key]}
              </div>
              {s ? (
                <StatusBadge tone={COLOR_TONE[s.color]}>
                  {scoreText(s.score, scale)} · {COLOR_LABEL[s.color]}
                </StatusBadge>
              ) : current ? (
                <StatusBadge tone={EVAL_STATUS_UI[status].tone}>{EVAL_STATUS_UI[status].label}</StatusBadge>
              ) : null}
            </div>
            {s && (
              <div className="mt-2 space-y-2 text-base">
                <p className="text-muted-foreground">
                  {s.byName ?? ""} · {formatDate(s.submittedAt)}
                </p>
                {s.comment && <p className="rounded-md bg-muted p-3">{s.comment}</p>}
                <details>
                  <summary className="cursor-pointer text-info">تفاصيل البنود</summary>
                  <ul className="mt-2 divide-y">
                    {criteria
                      .filter((c) => s.scores[c.id] != null)
                      .map((c) => (
                        <li key={c.id} className="flex justify-between gap-3 py-1.5">
                          <span>{c.label}</span>
                          <span className="font-medium tabular-nums">
                            {s.scores[c.id]} / {scaleMax(scale)}
                          </span>
                        </li>
                      ))}
                  </ul>
                </details>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
