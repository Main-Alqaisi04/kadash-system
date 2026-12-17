"use client";

import { useState, useTransition } from "react";
import { PackageCheck } from "lucide-react";
import { SuccessScreen } from "@/components/common/success-screen";
import { PersonPicker, type PersonOption } from "@/components/common/person-picker";
import { QtyStepper } from "@/components/common/qty-stepper";
import { ItemPicker } from "@/components/custody/item-picker";
import { newLine, type PickLine, type PickOption } from "@/components/custody/line-picker";
import { Button } from "@/components/ui/button";
import { personCustodyAction, takeBackAction, type PersonCustody } from "@/app/(app)/custody/actions";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";

/** V3 R1-C: choose a person → their custody appears → tick what came back (quantity adjustable) → confirmed at once. */
export function TakeBackFlow({ warehouseId, people, options }: { warehouseId: string; people: (PersonOption & { items: number })[]; options?: PickOption[] }) {
  const [who, setWho] = useState<string | null>(null);
  const [rows, setRows] = useState<PersonCustody | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  // a person who holds nothing on record: the keeper adds what arrived by hand (the balance may go negative, the admin reviews it)
  const [manual, setManual] = useState<PickLine[]>([newLine()]);
  const [done, setDone] = useState<{ docNo: string; id: string; name: string; n: number } | null>(null);
  const [pending, start] = useTransition();
  const key = (r: PersonCustody[number]) => `${r.holderId}|${r.itemId}|${r.condition}`;
  const person = people.find((p) => p.id === who);
  const picked = (rows ?? []).filter((r) => (qty[key(r)] ?? 0) > 0);

  function choose(id: string) {
    setWho(id);
    setRows(null);
    setQty({});
    setManual([newLine()]);
    setError(null);
    personCustodyAction(id).then((res) => (res.ok ? setRows(res.data ?? []) : setError(res.error)));
  }

  const manualLines = manual.filter((l) => l.itemId && Number(l.qty) > 0);
  const manualMode = !!rows && !rows.length && !!options;

  function submitManual() {
    setError(null);
    start(async () => {
      const res = await takeBackAction({ warehouseId, fromHolder: who!, notes: "", lines: manualLines.map((l) => ({ itemId: l.itemId, condition: l.condition, qty: l.qty })) });
      if (!res.ok) return setError(res.error);
      if (res.data) setDone({ ...res.data, name: person?.name ?? "", n: manualLines.length });
    });
  }

  function submit() {
    setError(null);
    const byHolder = new Map<string, typeof picked>();
    for (const r of picked) byHolder.set(r.holderId, [...(byHolder.get(r.holderId) ?? []), r]);
    start(async () => {
      let last: { docNo: string; id: string } | null = null;
      for (const [holderId, list] of byHolder) {
        const res = await takeBackAction({ warehouseId, fromHolder: holderId, notes: "", lines: list.map((r) => ({ itemId: r.itemId, condition: r.condition, qty: String(qty[key(r)]) })) });
        if (!res.ok) return setError(res.error);
        last = res.data ?? null;
      }
      if (last) setDone({ ...last, name: person?.name ?? "", n: picked.length });
    });
  }

  if (done)
    return (
      <SuccessScreen
        title="تم الاستلام"
        detail={`${done.docNo} — استلمت ${formatNumber(done.n)} ${done.n === 1 ? "صنف" : "أصناف"} من ${done.name}`}
        actions={[
          { label: "استلام من شخص آخر", onClick: () => { setDone(null); setWho(null); setRows(null); setQty({}); }, primary: true },
          { label: "عرض الإيصال", href: `/transfers/${done.id}` },
        ]}
      />
    );

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <PersonPicker people={people.map((p) => ({ ...p, sub: p.items ? `${formatNumber(p.items)} صنف في عهدته` : "لا عهدة مسجلة" }))} value={who} onChange={choose} label="من أي شخص؟" />
      {who && rows === null && !error && <p className="rounded-md border border-dashed p-4 text-center text-muted-foreground">جارٍ تحميل العهدة…</p>}
      {rows && !rows.length && !options && <p className="rounded-md border border-dashed p-4 text-center text-muted-foreground">لا يوجد شيء في عهدة هذا الشخص.</p>}
      {manualMode && (
        <>
          <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">لا شيء مسجّل في عهدته. يمكنك الاستلام منه، وسيظهر رصيده بالسالب للمراجعة.</p>
          <ItemPicker options={options!} lines={manual} onChange={setManual} fromBalance={false} />
        </>
      )}
      {rows && rows.length > 0 && (
        <>
          <p className="font-bold">اختر ما أعاده:</p>
          <ul className="space-y-3">
            {rows.map((r) => {
              const k = key(r);
              const q = qty[k] ?? 0;
              const on = q > 0;
              return (
                <li key={k} className={cn("rounded-xl border bg-card p-3", on && "border-success bg-success/5")}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-lg font-bold">{r.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {CONDITION_UI[r.condition].label} · عنده {formatNumber(r.qty)} {r.unit}
                        {r.projectName ? ` · ${r.projectName}` : ""}
                      </p>
                    </div>
                    <Button type="button" variant={on ? "outline" : "default"} className="shrink-0" onClick={() => setQty({ ...qty, [k]: on ? 0 : r.qty })}>
                      {on ? "إلغاء" : "أعاد الكل"}
                    </Button>
                  </div>
                  {on && (
                    <div className="mt-3">
                      <QtyStepper label={`كمية ${r.name}`} value={q} min={1} max={r.qty} decimal={r.decimal} onChange={(n) => setQty({ ...qty, [k]: n })} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
      {manualMode && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t bg-background/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
          <Button type="button" size="block" variant="success" className="h-14 text-lg" disabled={!manualLines.length || pending} onClick={submitManual}>
            <PackageCheck />
            {pending ? "جارٍ الحفظ…" : `استلمت ${formatNumber(manualLines.length)} ${manualLines.length === 1 ? "صنف" : "أصناف"}`}
          </Button>
        </div>
      )}
      {rows && rows.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t bg-background/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
          <Button type="button" size="block" variant="success" className="h-14 text-lg" disabled={!picked.length || pending} onClick={submit}>
            <PackageCheck />
            {pending ? "جارٍ الحفظ…" : `استلمت ${formatNumber(picked.length)} ${picked.length === 1 ? "صنف" : "أصناف"}`}
          </Button>
        </div>
      )}
    </div>
  );
}
