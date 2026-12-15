"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { attachProofAction, confirmersAction, sendTransferAction, type SendInput } from "@/app/(app)/custody/actions";
import type { Receiver } from "@/lib/data/transfers";
import { prepareImage } from "@/lib/image";
import { newLine, selectClass, type PickLine, type PickOption } from "./line-picker";
import { ItemPicker } from "./item-picker";

const GROUPS: { kinds: Receiver["kind"][]; label: string }[] = [
  { kinds: ["user"], label: "أشخاص" },
  { kinds: ["party"], label: "مقاولون" },
  { kinds: ["apartment", "floor"], label: "شقق وطوابق" },
  { kinds: ["warehouse"], label: "مستودع" },
];
const keyOf = (r: Receiver) => `${r.kind}|${r.ref}|${r.projectId ?? ""}`;
const NEEDS_CONFIRMER: Receiver["kind"][] = ["party", "apartment", "floor"];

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
  onDone?: () => void;
};

/** State and fields of "سلّمت" forms; the sheet and the inline card both render it. */
export function useSendForm({ mode, fromHolder, options, receivers, chain = null, request = null, onDone }: Props) {
  const [lines, setLines] = useState<PickLine[]>([newLine()]);
  const [to, setTo] = useState("");
  const [confirmer, setConfirmer] = useState("");
  const [confirmers, setConfirmers] = useState<{ id: string; name: string; role: string }[]>([]);
  const [notes, setNotes] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const list = useMemo(() => (mode === "return" ? receivers.filter((r) => r.kind === "warehouse") : receivers.filter((r) => r.kind !== "warehouse")), [mode, receivers]);
  const target = list.find((r) => keyOf(r) === to) ?? null;
  const needsConfirmer = !!target && NEEDS_CONFIRMER.includes(target.kind);

  function chooseTarget(value: string) {
    setTo(value);
    setConfirmer("");
    setConfirmers([]);
    const r = list.find((x) => keyOf(x) === value);
    if (r && NEEDS_CONFIRMER.includes(r.kind) && r.projectId) {
      confirmersAction(r.projectId).then((res) => res.ok && setConfirmers(res.data ?? []));
    }
  }

  function submit() {
    setError(null);
    if (!target) return setError(mode === "return" ? "اختر المستودع." : "اختر المستلم.");
    if (needsConfirmer && !confirmer) return setError("اختر من يؤكد الاستلام.");
    start(async () => {
      const res = await sendTransferAction({
        type: mode,
        fromHolder,
        toKind: target.kind,
        toRef: target.ref,
        toProject: target.projectId,
        confirmer: confirmer || null,
        chain,
        request,
        lines: lines.map((l) => ({ itemId: l.itemId, condition: l.condition, qty: l.qty })),
        notes,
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
      setProof(null);
      setLines([newLine()]);
      setTo("");
      setNotes("");
      onDone?.();
    });
  }

  const body = (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
      <Field label={mode === "return" ? "المستودع" : "المستلم"} required>
        <select className={selectClass} value={to} onChange={(e) => chooseTarget(e.target.value)} aria-label="المستلم">
          <option value="">{mode === "return" ? "اختر المستودع…" : "اختر المستلم…"}</option>
          {GROUPS.map((g) => {
            const rs = list.filter((r) => g.kinds.includes(r.kind));
            return rs.length ? (
              <optgroup key={g.label} label={g.label}>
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
      <Field label="المشروع المستهدف" hint={target ? undefined : "يظهر بعد اختيار المستلم."}>
        <div aria-label="المشروع المستهدف" className="flex h-12 items-center rounded-md border bg-muted/40 px-3 text-base text-muted-foreground">{target?.sub || "—"}</div>
      </Field>
      </div>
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
      <Field label="المواد" required>
        <ItemPicker options={options} lines={lines} onChange={setLines} fromBalance />
      </Field>
      {mode === "handover" && (
        <Field label="إرفاق صورة الإثبات (اختياري)">
          <input type="file" accept="image/*" capture="environment" aria-label="صورة الإثبات" className="block w-full text-base file:me-3 file:h-12 file:rounded-md file:border file:bg-card file:px-4" onChange={(e) => setProof(e.target.files?.[0] ?? null)} />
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
  return { body, submit, pending };
}

const LABEL: Record<SendInput["type"], { title: string; submit: string }> = {
  issue: { title: "تسليم من المستودع", submit: "سلّمت" },
  handover: { title: "سلّمت لفلان", submit: "تسليم وتأكيد الإرسال (سلّمت لفلان)" },
  return: { title: "إرجاع فائض للمستودع", submit: "أرجعت" },
};

export function SendSheet({ open, onOpenChange, ...props }: Props & { open: boolean; onOpenChange: (o: boolean) => void }) {
  const f = useSendForm({ ...props, onDone: () => { props.onDone?.(); onOpenChange(false); } });
  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={LABEL[props.mode].title} description="يبقى معلقاً حتى يؤكد المستلم." onSubmit={f.submit} pending={f.pending} submitLabel={LABEL[props.mode].submit} submitVariant="default" hint="سيتم إرسال إشعار فوري للمستلم، ولا تُغلق المهمة من حسابك حتى يضغط «استلمت».">
      {f.body}
    </FormSheet>
  );
}

export function SendInline(props: Props) {
  const f = useSendForm(props);
  return (
    <form
      className="space-y-4 rounded-lg border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        f.submit();
      }}
    >
      {f.body}
      <Button type="submit" variant="success" className="w-full" disabled={f.pending}>
        {f.pending ? "جارٍ الإرسال…" : LABEL[props.mode].submit}
      </Button>
    </form>
  );
}
