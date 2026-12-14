"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/components/common/form-sheet";
import { newLine, selectClass, type PickLine } from "@/components/custody/line-picker";
import { ItemPicker } from "@/components/custody/item-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminCorrectAction, custodyMoveAction } from "@/app/(app)/custody/actions";
import type { HolderStock, Receiver } from "@/lib/data/transfers";
import type { Condition } from "@/lib/import/normalize";
import { CONDITION_UI } from "@/lib/ui-labels";

type HolderOpt = { id: string; label: string };
type ItemOpt = { id: string; name: string; unit: string };
const keyOf = (r: Receiver) => `${r.kind}|${r.ref}|${r.projectId ?? ""}`;
const err = (m: string | null) => m && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{m}</p>;

function MoveForm({ stocks, receivers }: { stocks: HolderStock[]; receivers: Receiver[] }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [lines, setLines] = useState<PickLine[]>([newLine()]);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const src = stocks.find((s) => s.id === from);
  return (
    <form
      className="space-y-4 rounded-lg border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        const target = receivers.find((r) => keyOf(r) === to);
        if (!target) return setError("اختر الجهة المستلمة.");
        start(async () => {
          const res = await custodyMoveAction({ fromHolder: from, toKind: target.kind, toRef: target.ref, toProject: target.projectId, lines: lines.map((l) => ({ itemId: l.itemId, condition: l.condition, qty: l.qty })), reason });
          if (!res.ok) return setError(res.error);
          toast.success(`تم نقل العهدة ${res.data?.docNo ?? ""}`, { action: { label: "طباعة الإيصال", onClick: () => window.open(`/api/pdf/custody?transfer=${res.data?.id}`, "_blank") }, duration: 10000 });
          setLines([newLine()]);
          setReason("");
        });
      }}
    >
      <Field label="من عهدة" required>
        <select className={selectClass} value={from} onChange={(e) => { setFrom(e.target.value); setLines([newLine()]); }} aria-label="من عهدة">
          <option value="">اختر…</option>
          {stocks.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </Field>
      {src && <Field label="المواد" required><ItemPicker options={src.options} lines={lines} onChange={setLines} fromBalance /></Field>}
      <Field label="إلى" required>
        <select className={selectClass} value={to} onChange={(e) => setTo(e.target.value)} aria-label="إلى">
          <option value="">اختر…</option>
          {receivers.map((r) => <option key={keyOf(r)} value={keyOf(r)}>{r.label}{r.sub ? ` — ${r.sub}` : ""}</option>)}
        </select>
      </Field>
      <Field label="السبب" required hint="يُسجَّل في سجل التعديلات مع الحركة.">
        <Textarea rows={2} aria-label="السبب" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {err(error)}
      <Button type="submit" variant="success" className="w-full" disabled={pending}>{pending ? "جارٍ النقل…" : "نقل العهدة"}</Button>
    </form>
  );
}

function CorrectForm({ holders, items }: { holders: HolderOpt[]; items: ItemOpt[] }) {
  const [holder, setHolder] = useState("");
  const [item, setItem] = useState("");
  const [condition, setCondition] = useState<Condition>("used");
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-4 rounded-lg border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await adminCorrectAction({ holderId: holder, itemId: item, condition, delta, reason });
          if (!res.ok) return setError(res.error);
          toast.success(`تم تسجيل حركة التصحيح ${res.data?.docNo ?? ""}`);
          setDelta("");
          setReason("");
        });
      }}
    >
      <p className="text-sm text-muted-foreground">لا تُعدَّل الحركات المؤكدة. التصحيح حركة جديدة بسبب مكتوب: رقم موجب يضيف للرصيد وسالب يخصم منه.</p>
      <Field label="الجهة" required>
        <select className={selectClass} value={holder} onChange={(e) => setHolder(e.target.value)} aria-label="الجهة">
          <option value="">اختر…</option>
          {holders.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
        </select>
      </Field>
      <Field label="المادة" required>
        <select className={selectClass} value={item} onChange={(e) => setItem(e.target.value)} aria-label="المادة">
          <option value="">اختر…</option>
          {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="الحالة">
          <select className={selectClass} value={condition} onChange={(e) => setCondition(e.target.value as Condition)} aria-label="الحالة">
            {(Object.keys(CONDITION_UI) as Condition[]).map((c) => <option key={c} value={c}>{CONDITION_UI[c].label}</option>)}
          </select>
        </Field>
        <Field label="الفرق (±)" required>
          <Input type="number" inputMode="decimal" step="any" aria-label="الفرق (±)" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="مثال: -2" />
        </Field>
      </div>
      <Field label="السبب" required>
        <Textarea rows={2} aria-label="السبب" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {err(error)}
      <Button type="submit" variant="success" className="w-full" disabled={pending}>{pending ? "جارٍ الحفظ…" : "تسجيل التصحيح"}</Button>
    </form>
  );
}

export function MoveForms({ stocks, receivers, holders, items, canCorrect }: { stocks: HolderStock[]; receivers: Receiver[]; holders: HolderOpt[]; items: ItemOpt[]; canCorrect: boolean }) {
  return (
    <Tabs defaultValue="move" className="mx-auto max-w-2xl">
      <TabsList>
        <TabsTrigger value="move">نقل عهدة</TabsTrigger>
        {canCorrect && <TabsTrigger value="correct">تصحيح رصيد</TabsTrigger>}
      </TabsList>
      <TabsContent value="move" className="mt-4"><MoveForm stocks={stocks} receivers={receivers} /></TabsContent>
      {canCorrect && <TabsContent value="correct" className="mt-4"><CorrectForm holders={holders} items={items} /></TabsContent>}
    </Tabs>
  );
}
