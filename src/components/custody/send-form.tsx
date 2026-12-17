"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { PhotoField } from "@/components/common/photo-field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { attachProofAction, chainContextAction, sendTransferAction, type ChainContext, type SendInput } from "@/app/(app)/custody/actions";
import type { Receiver } from "@/lib/data/transfers";
import { prepareImage } from "@/lib/image";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { newLine, type PickLine, type PickOption } from "./line-picker";
import { ItemPicker } from "./item-picker";
import { useRecipient } from "./recipient-picker";

type Props = {
  mode: SendInput["type"];
  /** the holder the goods leave */
  fromHolder: string;
  options: PickOption[];
  receivers: Receiver[];
  /** continue an operation (the "return" task's chain), see create_transfer */
  chain?: string | null;
  /** a material request the return belongs to */
  request?: string | null;
  /** the receiver to preselect (e.g. the requester) */
  suggest?: { kind: Receiver["kind"]; ref: string } | null;
  onDone?: () => void;
};

function Choice({ value, onChange, items }: { value: string; onChange: (v: string) => void; items: { key: string; label: string; hint?: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-2" role="radiogroup">
      {items.map((i) => (
        <button key={i.key} type="button" role="radio" aria-checked={value === i.key} onClick={() => onChange(i.key)}
          className={cn("min-h-14 rounded-xl border-2 px-3 py-2 text-start", value === i.key ? "border-primary bg-primary-soft" : "bg-card hover:bg-muted")}>
          <span className="block font-bold">{i.label}</span>
          {i.hint && <span className="block text-sm text-muted-foreground">{i.hint}</span>}
        </button>
      ))}
    </div>
  );
}

/**
 * FIXES_R1 47-48-55. "سلّمت لفلان": تسليم كامل (default: one tap, everything of the operation, recipient named) or تسليم جزء.
 * "إرجاع فائض": لنفس المكان (back to where it came from, one tap) or أحدد بنفسي (warehouse + items + quantities).
 */
export function useSendForm({ mode, fromHolder, options, receivers, chain = null, request = null, suggest = null, onDone }: Props) {
  const isReturn = mode === "return";
  const [scope, setScope] = useState<"all" | "part">("all"); // handover: all/part · return: all = same place, part = my own choice
  const [lines, setLines] = useState<PickLine[]>([newLine()]);
  const [notes, setNotes] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ctx, setCtx] = useState<ChainContext | null>(null);
  const [pending, start] = useTransition();

  const rec = useRecipient({ receivers, only: isReturn ? ["warehouse"] : ["user", "party", "apartment", "floor"], label: isReturn ? "المستودع" : "لمن التسليم؟" });
  const { preselect } = rec;

  useEffect(() => {
    if (!chain) return;
    let live = true;
    chainContextAction(chain).then((r) => live && r.ok && r.data && setCtx(r.data));
    return () => { live = false; };
  }, [chain]);

  const warehouses = useMemo(() => receivers.filter((r) => r.kind === "warehouse" && r.ref !== fromHolder), [receivers, fromHolder]);
  const origin = useMemo(() => {
    if (!isReturn) return null;
    if (ctx?.originKind === "warehouse" && ctx.originRef) return warehouses.find((w) => w.ref === ctx.originRef) ?? null;
    return warehouses.length === 1 ? warehouses[0] : null;
  }, [isReturn, ctx, warehouses]);
  // the return goes "to the same place" when that place is known; otherwise the keeper picks it
  const sameOk = !isReturn || !!origin;
  const effScope = sameOk ? scope : "part";

  const sugKind = ctx?.requester ? "user" : suggest?.kind;
  const sugRef = ctx?.requester ?? suggest?.ref;
  const originRef = origin?.ref;
  useEffect(() => {
    if (isReturn) { if (originRef && effScope === "all") preselect("warehouse", originRef); return; }
    if (sugKind && sugRef) preselect(sugKind, sugRef);
  }, [isReturn, originRef, effScope, sugKind, sugRef, preselect]);

  const target = rec.target;
  const allLines = useMemo(() => options.filter((o) => (o.max ?? 0) > 0).map((o) => ({ ...newLine(), itemId: o.itemId, condition: o.condition ?? "new", qty: String(o.max) })), [options]);
  const useLines = effScope === "all" ? allLines : lines.filter((l) => l.itemId);

  function submit() {
    setError(null);
    if (!target) return setError(isReturn ? "اختر المستودع." : "اختر المستلم.");
    if (rec.needsConfirmer && !rec.confirmer) return setError("اختر من يؤكد الاستلام.");
    if (!useLines.length) return setError("أضف مادة واحدة على الأقل.");
    start(async () => {
      const res = await sendTransferAction({
        type: mode, fromHolder, toKind: target.kind, toRef: target.ref, toProject: target.projectId, confirmer: rec.confirmer || null, chain, request,
        lines: useLines.map((l) => ({ itemId: l.itemId, condition: l.condition, qty: l.qty })), notes,
      });
      if (!res.ok) return setError(res.error);
      if (proof && res.data?.id) {
        const fd = new FormData();
        fd.set("id", res.data.id);
        const p = await prepareImage(proof);
        fd.set("photo", p.photo);
        fd.set("thumb", p.thumb);
        const up = await attachProofAction(fd);
        if (!up.ok) toast.error(up.error);
      }
      toast.success(`تم الإرسال ${res.data?.docNo ?? ""} — بانتظار تأكيد ${target.label}`);
      setProof(null); setLines([newLine()]); setNotes(""); rec.reset();
      onDone?.();
    });
  }

  const body = (
    <>
      <Choice
        value={effScope}
        onChange={(v) => setScope(v as "all" | "part")}
        items={isReturn
          ? [{ key: "all", label: "لنفس المكان", hint: origin ? origin.label : "غير معروف" }, { key: "part", label: "أحدد بنفسي", hint: "المستودع والمواد" }]
          : [{ key: "all", label: "تسليم كامل", hint: "كل ما عندك بضغطة" }, { key: "part", label: "تسليم جزء", hint: "اختر المواد والكميات" }]}
      />
      {isReturn && effScope === "all" ? (
        <p className="rounded-lg border-2 border-primary bg-primary-soft p-3 font-bold">رجوع إلى {origin?.label}</p>
      ) : (
        rec.element
      )}
      {effScope === "all" ? (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          {isReturn ? "يُرجَع" : "يُسلَّم"} كل ما عندك من هذه العملية: {formatNumber(allLines.length)} {allLines.length === 1 ? "صنف" : "أصناف"}.
        </p>
      ) : (
        <Field label="المواد" required>
          <ItemPicker options={options} lines={lines} onChange={setLines} fromBalance />
        </Field>
      )}
      {mode === "handover" && (
        <Field label="صورة إثبات (اختياري)">
          <PhotoField file={proof} onChange={setProof} ariaLabel="صورة الإثبات" />
        </Field>
      )}
      <Field label="ملاحظة">
        <Textarea rows={2} aria-label="ملاحظة" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {error && (
        <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
          {error}
        </p>
      )}
    </>
  );
  return { body, submit, pending, target };
}

const LABEL: Record<SendInput["type"], { title: string; submit: string }> = {
  issue: { title: "تسليم من المستودع", submit: "سلّمت" },
  handover: { title: "سلّمت لفلان", submit: "تسليم" },
  return: { title: "إرجاع فائض للمستودع", submit: "أرجعت" },
};

export function SendSheet({ open, onOpenChange, ...props }: Props & { open: boolean; onOpenChange: (o: boolean) => void }) {
  const f = useSendForm({ ...props, onDone: () => { props.onDone?.(); onOpenChange(false); } });
  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={LABEL[props.mode].title} onSubmit={f.submit} pending={f.pending}
      submitLabel={f.target && props.mode === "handover" ? `${LABEL[props.mode].submit} لـ ${f.target.label}` : LABEL[props.mode].submit} submitVariant="success"
      hint="يبقى معلقاً حتى يؤكد المستلم، ويصله إشعار فوري.">
      {f.body}
    </FormSheet>
  );
}

export function SendInline(props: Props) {
  const f = useSendForm(props);
  return (
    <form className="space-y-4 rounded-lg border bg-card p-4" onSubmit={(e) => { e.preventDefault(); f.submit(); }}>
      {f.body}
      <Button type="submit" variant="success" className="w-full" disabled={f.pending}>
        {f.pending ? "جارٍ الإرسال…" : LABEL[props.mode].submit}
      </Button>
    </form>
  );
}
