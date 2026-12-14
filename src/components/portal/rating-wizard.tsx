"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Frown, Meh, Smile, ThumbsDown, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { submitRatingAction, submitTicketRatingAction } from "@/app/c/actions";
import { cn } from "@/lib/utils";
import { BotFields } from "./bot-fields";
import { DetailsFields, detailsError, emptyDetails, type Details } from "./details-fields";

type Props = {
  /** apartment rating (portal link token) or the maintenance rating of one ticket */
  mode: { kind: "apartment"; token: string; projects: { id: string; name: string }[] } | { kind: "maintenance"; ticketToken: string };
  criteria: { id: string; label: string }[];
  siteKey: string | null;
};

const FACES = [
  { score: 1, label: "سيئ", Icon: Frown, cls: "text-danger border-danger bg-danger/10" },
  { score: 2, label: "مقبول", Icon: Meh, cls: "text-warning border-warning bg-warning/15" },
  { score: 3, label: "ممتاز", Icon: Smile, cls: "text-success border-success bg-success/10" },
] as const;

/** One question per screen: details → راضٍ / غير راضٍ → each point with three faces → notes. */
export function RatingWizard({ mode, criteria, siteKey }: Props) {
  const apartment = mode.kind === "apartment";
  const [step, setStep] = useState(apartment ? 0 : 1);
  const [d, setD] = useState<Details>(emptyDetails);
  const [satisfied, setSatisfied] = useState<boolean | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const qStart = 2;
  const notesStep = qStart + criteria.length;

  if (done) {
    return (
      <div className="rounded-xl border bg-card p-6 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
        <h1 className="mt-3 text-xl font-bold">شكراً لك</h1>
        <p className="mt-2 text-muted-foreground">وصل تقييمك وسنأخذه بالاعتبار.</p>
      </div>
    );
  }

  function next() {
    setError(null);
    if (step === 0) {
      const e = detailsError(d);
      if (e) return setError(e);
    }
    if (step === 1 && satisfied === null) return setError("اختر راضٍ أو غير راضٍ.");
    if (step >= qStart && step < notesStep && !scores[criteria[step - qStart].id]) return setError("اختر وجهاً.");
    setStep(step + 1);
  }

  function send(form: HTMLFormElement) {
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

  const total = notesStep + 1 - (apartment ? 0 : 1);
  const shown = step + 1 - (apartment ? 0 : 1);
  return (
    <form
      className="relative space-y-5 rounded-xl border bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (step === notesStep) send(e.currentTarget);
        else next();
      }}
    >
      <p className="text-sm text-muted-foreground">
        {shown} من {total}
      </p>
      {step === 0 && apartment && (
        <>
          <h1 className="text-xl font-bold">تقييم الشقة</h1>
          <DetailsFields value={d} onChange={setD} projects={mode.projects} />
        </>
      )}
      {step === 1 && (
        <>
          <h1 className="text-xl font-bold">{apartment ? "هل أنت راضٍ عن شقتك؟" : "هل أنت راضٍ عن الصيانة؟"}</h1>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" aria-pressed={satisfied === true} onClick={() => setSatisfied(true)} className={cn("flex h-28 flex-col items-center justify-center gap-2 rounded-xl border-2 text-lg font-bold", satisfied === true ? "border-success bg-success/10 text-success" : "hover:bg-muted")}>
              <ThumbsUp className="size-8" aria-hidden />
              راضٍ
            </button>
            <button type="button" aria-pressed={satisfied === false} onClick={() => setSatisfied(false)} className={cn("flex h-28 flex-col items-center justify-center gap-2 rounded-xl border-2 text-lg font-bold", satisfied === false ? "border-danger bg-danger/10 text-danger" : "hover:bg-muted")}>
              <ThumbsDown className="size-8" aria-hidden />
              غير راضٍ
            </button>
          </div>
        </>
      )}
      {step >= qStart && step < notesStep && (
        <>
          <h1 className="text-xl font-bold" data-question>
            {criteria[step - qStart].label}
          </h1>
          <div className="grid grid-cols-3 gap-3">
            {FACES.map(({ score, label, Icon, cls }) => {
              const on = scores[criteria[step - qStart].id] === score;
              return (
                <button key={score} type="button" aria-pressed={on} onClick={() => setScores({ ...scores, [criteria[step - qStart].id]: score })} className={cn("flex h-28 flex-col items-center justify-center gap-2 rounded-xl border-2 text-base font-bold", on ? cls : "hover:bg-muted")}>
                  <Icon className="size-9" aria-hidden />
                  {label}
                </button>
              );
            })}
          </div>
        </>
      )}
      {step === notesStep && (
        <>
          <h1 className="text-xl font-bold">ملاحظات (اختياري)</h1>
          <Textarea rows={4} aria-label="ملاحظات" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </>
      )}
      <BotFields siteKey={siteKey} widget={step === notesStep} />
      {error && (
        <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
          {error}
        </p>
      )}
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Button type="submit" variant={step === notesStep ? "success" : "default"} disabled={pending}>
          {step === notesStep ? (pending ? "جارٍ الإرسال…" : "إرسال التقييم") : "التالي"}
        </Button>
        {step > (apartment ? 0 : 1) && (
          <Button type="button" variant="secondary" onClick={() => setStep(step - 1)}>
            رجوع
          </Button>
        )}
      </div>
    </form>
  );
}
