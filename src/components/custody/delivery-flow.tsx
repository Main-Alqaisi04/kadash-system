"use client";

import { useMemo, useState, useTransition } from "react";
import { ArrowRight, Repeat, Send } from "lucide-react";
import { toast } from "sonner";
import { SuccessScreen } from "@/components/common/success-screen";
import { PersonPicker, type PersonOption } from "@/components/common/person-picker";
import { Field } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { confirmersAction, sendTransferAction } from "@/app/(app)/custody/actions";
import { rememberChoiceAction } from "@/lib/choice-actions";
import type { LastOperation } from "@/lib/data/picker";
import type { Receiver } from "@/lib/data/transfers";
import type { Condition } from "@/lib/import/normalize";
import { formatNumber } from "@/lib/format";
import { toNumber } from "@/lib/digits";
import { ToolCheck } from "@/components/reports/tool-check";
import { ItemPicker, type PickerKit } from "./item-picker";
import { newLine, selectClass, type PickLine, type PickOption } from "./line-picker";

const keyOf = (r: Receiver) => `${r.kind}|${r.ref}|${r.projectId ?? ""}`;
const NEEDS_CONFIRMER: Receiver["kind"][] = ["party", "apartment", "floor"];
const KIND_LABEL: Record<Receiver["kind"], string> = { user: "أشخاص", party: "مقاولون", apartment: "شقق", floor: "طوابق", warehouse: "مستودع" };

/**
 * V3 R1-B: the delivery screen is three short steps on one page: 1) choose items, 2) choose who gets them (a person, or a
 * project / contractor / warehouse), 3) read the summary "رح تسلّم 5 أصناف لفلان" and confirm. Then a big ✓.
 */
export function DeliveryFlow({
  fromHolder,
  options,
  receivers,
  recent,
  kits,
  last,
  request = null,
  initialLines,
}: {
  fromHolder: string;
  options: PickOption[];
  receivers: Receiver[];
  recent: string[];
  kits: PickerKit[];
  last: LastOperation;
  request?: string | null;
  /** a request opens the screen already filled (the keeper edits it, then chooses who receives it) */
  initialLines?: { itemId: string; qty: number; condition: Condition }[];
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [lines, setLines] = useState<PickLine[]>(() => (initialLines?.length ? initialLines.map((l) => ({ ...newLine(), itemId: l.itemId, qty: String(l.qty), condition: l.condition })) : [newLine()]));
  const [to, setTo] = useState("");
  const [confirmer, setConfirmer] = useState("");
  const [confirmers, setConfirmers] = useState<{ id: string; name: string; role: string }[]>([]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ docNo: string; id: string; to: string } | null>(null);
  const [pending, start] = useTransition();

  const list = useMemo(() => receivers.filter((r) => r.kind !== "warehouse" || r.ref !== fromHolder), [receivers, fromHolder]);
  const people = useMemo<PersonOption[]>(() => list.filter((r) => r.kind === "user").map((r) => ({ id: keyOf(r), name: r.label, role: r.sub ? "حسب المشروع" : "أشخاص", sub: r.sub })), [list]);
  const others = useMemo(() => list.filter((r) => r.kind !== "user"), [list]);
  const target = list.find((r) => keyOf(r) === to) ?? null;
  const chosen = lines.filter((l) => l.itemId);
  const needsConfirmer = !!target && NEEDS_CONFIRMER.includes(target.kind);

  function choose(value: string) {
    setTo(value);
    setConfirmer("");
    setConfirmers([]);
    setError(null);
    const r = list.find((x) => keyOf(x) === value);
    if (r?.kind === "user") void rememberChoiceAction("person", r.ref);
    if (r && NEEDS_CONFIRMER.includes(r.kind) && r.projectId) confirmersAction(r.projectId).then((res) => res.ok && setConfirmers(res.data ?? []));
  }

  function repeatLast() {
    if (!last) return;
    const mk = (l: LastOperation extends null ? never : NonNullable<LastOperation>["lines"][number]) => ({ ...newLine(), itemId: l.itemId, qty: String(l.qty), condition: l.condition });
    setLines(last.lines.filter((l) => options.some((o) => o.itemId === l.itemId)).map(mk));
    const r = list.find((x) => x.kind === last.toKind && x.ref === last.toRef && (x.projectId ?? null) === (last.toProject ?? null)) ?? list.find((x) => x.kind === last.toKind && x.ref === last.toRef);
    if (r) choose(keyOf(r));
    toast.success("جاهز: نفس مواد آخر عملية. عدّل ما تريد.");
  }

  function submit() {
    setError(null);
    if (!target) return setError("اختر المستلم.");
    if (needsConfirmer && !confirmer) return setError("اختر من يؤكد الاستلام.");
    start(async () => {
      const res = await sendTransferAction({
        type: "issue",
        fromHolder,
        toKind: target.kind,
        toRef: target.ref,
        toProject: target.projectId,
        confirmer: confirmer || null,
        chain: null,
        request,
        lines: chosen.map((l) => ({ itemId: l.itemId, condition: l.condition, qty: String(toNumber(l.qty)) })),
        notes,
      });
      if (!res.ok) return setError(res.error);
      setDone({ docNo: res.data?.docNo ?? "", id: res.data?.id ?? "", to: target.label });
    });
  }

  function reset() {
    setDone(null);
    setStep(1);
    setLines([newLine()]);
    setTo("");
    setNotes("");
  }

  if (done)
    return (
      <SuccessScreen
        title="تم التسليم"
        detail={`${done.docNo ? done.docNo + " — " : ""}بانتظار تأكيد ${done.to}`}
        actions={[
          { label: "تسليم جديد", onClick: reset, primary: true },
          ...(done.id ? [{ label: "عرض الإيصال", href: `/transfers/${done.id}` }] : []),
        ]}
      />
    );

  const count = chosen.length;
  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-3 gap-2 text-center text-sm font-medium" aria-label="خطوات التسليم">
        {["المواد", "المستلم", "تأكيد"].map((t, i) => (
          <li key={t} aria-current={step === i + 1 ? "step" : undefined} className={step === i + 1 ? "rounded-lg bg-primary py-2 text-primary-foreground" : step > i + 1 ? "rounded-lg bg-success/15 py-2 text-success" : "rounded-lg bg-muted py-2 text-muted-foreground"}>
            {t}
          </li>
        ))}
      </ol>

      {step === 1 && (
        <div className="space-y-4 pb-20 md:pb-0">
          {last && last.lines.length > 0 && count === 0 && (
            <Button type="button" variant="outline" size="block" onClick={repeatLast}>
              <Repeat />
              كرّر آخر عملية ({formatNumber(last.lines.length)} صنف)
            </Button>
          )}
          <ItemPicker options={options} lines={lines} onChange={setLines} fromBalance={false} recent={recent} kits={kits} onNext={() => setStep(2)} />
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 pb-20 md:pb-0">
          <button type="button" className="inline-flex min-h-11 items-center gap-1 font-medium text-primary" onClick={() => setStep(1)}>
            <ArrowRight className="size-5" aria-hidden />
            رجوع للمواد
          </button>
          <Field label="لمن التسليم؟" required>
            <PersonPicker people={people} value={target?.kind === "user" ? to : null} onChange={choose} label="اختر الشخص" />
          </Field>
          {others.length > 0 && (
            <Field label="أو مشروع / مقاول / مستودع">
              <select className={selectClass} aria-label="مستلم آخر" value={target && target.kind !== "user" ? to : ""} onChange={(e) => e.target.value && choose(e.target.value)}>
                <option value="">اختر…</option>
                {(["party", "apartment", "floor", "warehouse"] as const).map((k) => {
                  const rs = others.filter((r) => r.kind === k);
                  return rs.length ? (
                    <optgroup key={k} label={KIND_LABEL[k]}>
                      {rs.map((r) => (
                        <option key={keyOf(r)} value={keyOf(r)}>
                          {r.label}
                          {r.sub ? ` — ${r.sub}` : ""}
                        </option>
                      ))}
                    </optgroup>
                  ) : null;
                })}
              </select>
            </Field>
          )}
          {needsConfirmer && (
            <Field label="من يؤكد الاستلام؟" required hint="يصله إشعار ويبقى التسليم معلقاً حتى يؤكد.">
              <select className={selectClass} value={confirmer} onChange={(e) => setConfirmer(e.target.value)} aria-label="من يؤكد الاستلام">
                <option value="">اختر…</option>
                {confirmers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.role}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="ملاحظة">
            <Textarea rows={2} aria-label="ملاحظة" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
          <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t bg-background/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
            <Button type="button" size="block" variant="success" className="h-14 text-lg" disabled={!target || (needsConfirmer && !confirmer)} onClick={() => setStep(3)}>
              التالي
            </Button>
          </div>
        </div>
      )}

      {step === 3 && target && (
        <div className="space-y-4 pb-20 md:pb-0">
          <button type="button" className="inline-flex min-h-11 items-center gap-1 font-medium text-primary" onClick={() => setStep(2)}>
            <ArrowRight className="size-5" aria-hidden />
            رجوع
          </button>
          <p className="rounded-xl border-2 border-success bg-success/10 p-4 text-xl font-bold leading-relaxed" data-testid="delivery-summary">
            رح تسلّم {formatNumber(count)} {count === 1 ? "صنف" : "أصناف"} لـ {target.label}
            {target.sub ? <span className="block text-base font-normal text-muted-foreground">{target.sub}</span> : null}
          </p>
          <ul className="divide-y rounded-xl border bg-card">
            {chosen.map((l) => {
              const o = options.find((x) => x.itemId === l.itemId);
              return (
                <li key={l.key} className="flex items-center justify-between gap-3 p-3">
                  <span className="font-medium">{o?.name}</span>
                  <span className="font-bold tabular-nums">{formatNumber(toNumber(l.qty) || 0)} {o?.unit}</span>
                </li>
              );
            })}
          </ul>
          <ToolCheck tools={chosen.map((l) => options.find((o) => o.itemId === l.itemId)).filter((o): o is PickOption => !!o && (o.itemClass === "tool" || o.itemClass === "asset")).map((o) => ({ itemId: o.itemId, name: o.name }))} />
          {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
          <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t bg-background/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
            <Button type="button" size="block" variant="success" className="h-14 text-lg" disabled={pending} onClick={submit}>
              <Send />
              {pending ? "جارٍ الإرسال…" : "تأكيد التسليم"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
