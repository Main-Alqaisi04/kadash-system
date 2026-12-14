import Link from "next/link";
import { StatusBadge, stripeClass } from "@/components/common/status-badge";
import { COLOR_LABEL, COLOR_TONE, EVAL_STATUS_UI, scoreText } from "@/lib/evaluations";
import type { EvaluationRow } from "@/lib/data/evaluations";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** One evaluation as a card. `showPerson` for the manager / admin lists. */
export function EvalCard({ ev, showPerson, waiting }: { ev: EvaluationRow; showPerson?: boolean; waiting?: boolean }) {
  const st = EVAL_STATUS_UI[ev.status];
  const tone = ev.late ? "danger" : st.tone;
  return (
    <Link href={`/evaluations/${ev.id}`} className={cn("block rounded-lg border border-s-4 bg-card p-4 hover:bg-muted/40", stripeClass[tone])} data-eval-id={ev.id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-lg font-bold">{showPerson ? ev.employeeName : ev.cycleName}</div>
          <div className="text-muted-foreground">
            {showPerson ? `${ev.cycleName} · ` : ""}حتى {formatDate(ev.endsOn)}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {waiting && <StatusBadge tone="warning">بانتظارك</StatusBadge>}
          {ev.late && <StatusBadge tone="danger">متأخر</StatusBadge>}
          {ev.status === "done" && ev.finalColor ? (
            <StatusBadge tone={COLOR_TONE[ev.finalColor]}>
              {scoreText(ev.finalScore, ev.scale)} · {COLOR_LABEL[ev.finalColor]}
            </StatusBadge>
          ) : (
            <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
          )}
        </div>
      </div>
    </Link>
  );
}
