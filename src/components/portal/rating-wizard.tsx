"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Star, ThumbsDown, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { submitRatingAction, submitTicketRatingAction } from "@/app/c/actions";
import { cn } from "@/lib/utils";
import { BotFields } from "./bot-fields";
import { DetailsFields, detailsError, emptyDetails, type Details } from "./details-fields";

type Props = {
  /** apartment rating (portal link token) or the maintenance rating of one ticket */
  mode: { kind: "apartment"; token: string; projects: { id: string; name: string }[]; fixed?: { projectId: string; projectName: string; number: string } | null } | { kind: "maintenance"; ticketToken: string };
  criteria: { id: string; label: string }[];
  siteKey: string | null;
};

/** Stars are 1-3 (the stored scale: سيئ / مقبول / ممتاز). */
function Stars({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
      <span className="min-w-0 flex-1 text-base font-medium" data-question>{label}</span>
      <span className="flex shrink-0 gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} من 3`} onClick={() => onChange(n)} className="grid size-12 place-items-center">
            <Star className={cn("size-9", n <= value ? "fill-warning text-warning" : "text-muted-foreground/50")} />
          </button>
        ))}
      </span>
    </div>
  );
}

/** One page (R1 68): details → راضٍ / غير راضٍ → stars for each point → one optional note → one «إرسال». */
export function RatingWizard({ mode, criteria, siteKey }: Props) {
  const apartment = mode.kind === "apartment";
  const fixed = apartment ? mode.fixed : null;
  const [d, setD] = useState<Details>(fixed ? { ...emptyDetails, project: fixed.projectId, apartment: fixed.number } : emptyDetails);
  const [satisfied, setSatisfied] = useState<boolean | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  if (done) {
    return (
      <div className="rounded-xl border bg-card p-6 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
        <h1 className="mt-3 text-xl font-bold">شكراً لك</h1>
        <p className="mt-2 text-muted-foreground">وصل تقييمك وسنأخذه بالاعتبار.</p>
      </div>
    );
  }

  function send(form: HTMLFormElement) {
    setError(null);
    const e = apartment ? detailsError(d) : null;
    if (e) return setError(e);
    if (satisfied === null) return setError("اختر راضٍ أو غير راضٍ.");
    const fd = new FormData(form);
    fd.set("satisfied", satisfied ? "yes" : "no");
    fd.set("notes", notes);
    fd.set("answers", JSON.stringify(criteria.filter((c) => scores[c.id]).map((c) => ({ label: c.label, score: scores[c.id] }))));
    if (apartment) {
      fd.set("name", d.name);
      fd.set("phone", d.phone);
      fd.set("project", d.project);
      fd.set("apartment", d.apartment);
      fd.set("address", d.address);
    }
    start(async () => {
      const res = apartment ? await submitRatingAction(mode.token, fd) : await submitTicketRatingAction(mode.ticketToken, fd);
      if (!res.ok) return setError(res.error);
      setDone(true);
    });
  }

  return (
    <form className="relative space-y-5 rounded-xl border bg-card p-5" onSubmit={(e) => { e.preventDefault(); send(e.currentTarget); }}>
      <h1 className="text-xl font-bold">{apartment ? "تقييم الشقة" : "تقييم الصيانة"}</h1>
      {apartment && <DetailsFields value={d} onChange={setD} projects={mode.projects} fixed={fixed} />}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" aria-pressed={satisfied === true} onClick={() => setSatisfied(true)} className={cn("flex h-20 flex-col items-center justify-center gap-1 rounded-xl border-2 text-lg font-bold", satisfied === true ? "border-success bg-success/10 text-success" : "hover:bg-muted")}>
          <ThumbsUp className="size-7" aria-hidden />
          راضٍ
        </button>
        <button type="button" aria-pressed={satisfied === false} onClick={() => setSatisfied(false)} className={cn("flex h-20 flex-col items-center justify-center gap-1 rounded-xl border-2 text-lg font-bold", satisfied === false ? "border-danger bg-danger/10 text-danger" : "hover:bg-muted")}>
          <ThumbsDown className="size-7" aria-hidden />
          غير راضٍ
        </button>
      </div>
      {criteria.length > 0 && (
        <div className="space-y-2">
          {criteria.map((c) => <Stars key={c.id} label={c.label} value={scores[c.id] ?? 0} onChange={(n) => setScores({ ...scores, [c.id]: n })} />)}
        </div>
      )}
      <label className="block space-y-1.5">
        <span className="text-base font-medium">ملاحظة (اختياري)</span>
        <Textarea rows={3} aria-label="ملاحظات" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <BotFields siteKey={siteKey} widget />
      {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
      <Button type="submit" variant="success" className="w-full" disabled={pending}>{pending ? "جارٍ الإرسال…" : "إرسال التقييم"}</Button>
    </form>
  );
}
