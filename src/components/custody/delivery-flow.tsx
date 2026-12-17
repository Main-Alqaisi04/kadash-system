"use client";

import { useState, useTransition } from "react";
import { Repeat, Send } from "lucide-react";
import { toast } from "sonner";
import { StickyBar } from "@/components/common/sticky-bar";
import { UndoBar } from "@/components/common/undo-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cancelTransferAction, sendTransferAction } from "@/app/(app)/custody/actions";
import type { LastOperation } from "@/lib/data/picker";
import type { Receiver } from "@/lib/data/transfers";
import type { Condition } from "@/lib/import/normalize";
import { formatNumber } from "@/lib/format";
import { toNumber } from "@/lib/digits";
import { ToolCheck } from "@/components/reports/tool-check";
import { ItemPicker, type PickerKit } from "./item-picker";
import { newLine, type PickLine, type PickOption } from "./line-picker";
import { useRecipient } from "./recipient-picker";

type Done = { id: string; label: string; lines: PickLine[]; toKey: string };

/**
 * FIXES_R1 51-52: the warehouse delivery is ONE page — recipient on top, items below, one "تسليم" button. No wizard, no
 * summary, no success screen: it runs at once and a small bar shows "تم ✓ … تراجع" for 5 seconds (undo cancels the
 * transfer, which is still بالطريق, and puts everything back on the page).
 */
export function DeliveryFlow({
  fromHolder,
  options,
  receivers,
  recent,
  recipients = [],
  kits,
  last,
  request = null,
  initialLines,
}: {
  fromHolder: string;
  options: PickOption[];
  receivers: Receiver[];
  recent: string[];
  /** the last people I delivered to (quick buttons) */
  recipients?: string[];
  kits: PickerKit[];
  last: LastOperation;
  request?: string | null;
  /** a request opens the screen already filled (the keeper edits it, then chooses who receives it) */
  initialLines?: { itemId: string; qty: number; condition: Condition }[];
}) {
  const [lines, setLines] = useState<PickLine[]>(() => (initialLines?.length ? initialLines.map((l) => ({ ...newLine(), itemId: l.itemId, qty: String(l.qty), condition: l.condition })) : [newLine()]));
  const list = receivers.filter((r) => r.kind !== "warehouse" || r.ref !== fromHolder);
  const rec = useRecipient({ receivers: list, quick: recipients, driversFirst: true });
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [pending, start] = useTransition();
  const chosen = lines.filter((l) => l.itemId);
  const { target } = rec;

  function repeatLast() {
    if (!last) return;
    setLines(last.lines.filter((l) => options.some((o) => o.itemId === l.itemId)).map((l) => ({ ...newLine(), itemId: l.itemId, qty: String(l.qty), condition: l.condition })));
    rec.preselect(last.toKind, last.toRef, last.toProject);
    toast.success("جاهز: نفس مواد آخر عملية. عدّل ما تريد.");
  }

  function submit() {
    setError(null);
    if (!target) return setError("اختر المستلم.");
    if (rec.needsConfirmer && !rec.confirmer) return setError("اختر من يؤكد الاستلام.");
    start(async () => {
      const sent = { lines, to: target };
      const res = await sendTransferAction({
        type: "issue",
        fromHolder,
        toKind: target.kind,
        toRef: target.ref,
        toProject: target.projectId,
        confirmer: rec.confirmer || null,
        chain: null,
        request,
        lines: chosen.map((l) => ({ itemId: l.itemId, condition: l.condition, qty: String(toNumber(l.qty)) })),
        notes,
      });
      if (!res.ok) return setError(res.error);
      setDone({ id: res.data?.id ?? "", label: sent.to.label, lines: sent.lines, toKey: `${sent.to.kind}|${sent.to.ref}|${sent.to.projectId ?? ""}` });
      setLines([newLine()]);
      rec.reset();
      setNotes("");
    });
  }

  function undo() {
    if (!done) return;
    const d = done;
    start(async () => {
      const res = await cancelTransferAction(d.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setLines(d.lines);
      const [kind, ref, project] = d.toKey.split("|");
      rec.preselect(kind as Receiver["kind"], ref, project || null);
      setDone(null);
      toast.success("تم التراجع. التسليم أُلغي.");
    });
  }

  const count = chosen.length;
  return (
    <div className="space-y-4 pb-24 md:pb-0">
      {last && last.lines.length > 0 && count === 0 && (
        <Button type="button" variant="outline" size="block" onClick={repeatLast}>
          <Repeat />
          كرّر آخر عملية ({formatNumber(last.lines.length)} صنف)
        </Button>
      )}
      {rec.element}
      <ItemPicker options={options} lines={lines} onChange={setLines} fromBalance={false} recent={recent} kits={kits} />
      <ToolCheck tools={chosen.map((l) => options.find((o) => o.itemId === l.itemId)).filter((o): o is PickOption => !!o && (o.itemClass === "tool" || o.itemClass === "asset")).map((o) => ({ itemId: o.itemId, name: o.name }))} />
      <Input aria-label="ملاحظة" placeholder="ملاحظة (اختياري)" className="h-12" value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
      <StickyBar>
        <Button type="button" size="block" variant="success" className="h-14 text-lg" disabled={pending || !count || !rec.ready} onClick={submit}>
          <Send />
          {pending ? "جارٍ التسليم…" : target ? `تسليم لـ ${target.label} (${formatNumber(count)})` : "تسليم"}
        </Button>
      </StickyBar>
      {done && <UndoBar key={done.id} message={`تم ✓ التسليم لـ ${done.label}`} busy={pending} onUndo={undo} onClose={() => setDone(null)} />}
    </div>
  );
}
