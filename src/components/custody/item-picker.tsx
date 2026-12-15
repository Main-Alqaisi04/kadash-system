"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Boxes, ChevronLeft, Droplets, Hammer, History, Layers, Lightbulb, Package, PaintBucket, Plus, Search, ShoppingBasket, Trash2, TriangleAlert, Wrench, X, Zap, type LucideIcon } from "lucide-react";
import { QtyStepper } from "@/components/common/qty-stepper";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toNumber } from "@/lib/digits";
import type { Condition } from "@/lib/import/normalize";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";
import { newLine, type PickLine, type PickOption } from "./line-picker";

export type PickerKit = { id: string; name: string; lines: { itemId: string; qty: number; condition: Condition }[] };

type Kind = "all" | "tool" | "consumable";
const KINDS: { key: Kind; label: string; icon: LucideIcon }[] = [
  { key: "all", label: "الكل", icon: Boxes },
  { key: "tool", label: "عدة", icon: Wrench },
  { key: "consumable", label: "مواد", icon: Package },
];
const NO_GROUP = "بدون مجموعة";

/** An icon per group, from the group's name (no setting to maintain). */
const GROUP_ICONS: [RegExp, LucideIcon][] = [
  [/كهرب|اضاء|إضاء|سلك|كابل/, Zap],
  [/سباك|مياه|ماء|صرف|حنفي/, Droplets],
  [/دهان|طلاء|بوية|لون/, PaintBucket],
  [/عدة|اداة|أداة|ادوات|أدوات|مفك|مثقاب/, Hammer],
  [/اضاءة|لمبة|مصباح|إنارة/, Lightbulb],
];
export const groupIcon = (name: string): LucideIcon => GROUP_ICONS.find(([re]) => re.test(name))?.[1] ?? Layers;

const isTool = (o?: PickOption) => o?.itemClass === "tool" || o?.itemClass === "asset";
const kindOf = (o: PickOption): "tool" | "consumable" => (isTool(o) ? "tool" : "consumable");
const COND_ALL: { key: Condition; on: string }[] = [
  { key: "new", on: "border-info bg-info text-white" },
  { key: "used", on: "border-warning bg-warning text-black" },
  { key: "damaged", on: "border-danger bg-danger text-white" },
];

/**
 * V3 R1-E: ONE picker for every custody form.
 * 1) three big tiles الكل / عدة / مواد   2) group tiles with an icon   3) big item cards: name, balance, + / −, condition
 * Search is always on top; recent items and ready kits come first. Zero balance is greyed with a warning, never hidden.
 * `fromBalance`: options are balances (item + condition fixed). A quantity above the balance only warns (the admin's
 * setting decides whether the server refuses).
 */
export function ItemPicker({
  options,
  lines,
  onChange,
  fromBalance,
  recent = [],
  kits = [],
  onNext,
  nextLabel = "التالي",
}: {
  options: PickOption[];
  lines: PickLine[];
  onChange: (lines: PickLine[]) => void;
  fromBalance: boolean;
  addLabel?: string;
  recent?: string[];
  kits?: PickerKit[];
  onNext?: () => void;
  nextLabel?: string;
}) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const keyOf = (o: PickOption) => `${o.itemId}|${o.condition ?? ""}`;
  const chosen = lines.filter((l) => l.itemId);
  const matches = (l: PickLine, o: PickOption) => (fromBalance ? l.itemId === o.itemId && l.condition === o.condition : l.itemId === o.itemId);
  const lineOf = (o: PickOption) => chosen.find((l) => matches(l, o));
  const optionOf = (l: PickLine) => options.find((o) => matches(l, o));
  const rank = (o: PickOption) => {
    const i = recent.indexOf(o.itemId);
    return i < 0 ? 999 : i;
  };
  const sorted = useMemo(() => [...options].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "ar")), [options, recent]); // eslint-disable-line react-hooks/exhaustive-deps

  const defaultCond = (o: PickOption): Condition => o.condition ?? (isTool(o) ? "used" : "new");
  const balanceOf = (o: PickOption, cond: Condition) => (o.balances ? (o.balances[cond] ?? 0) : o.max);
  const totalOf = (o: PickOption) => (o.balances ? Object.values(o.balances).reduce((n, v) => n + (v ?? 0), 0) : o.max);

  function add(o: PickOption, qty = 1, cond?: Condition) {
    if (lineOf(o)) return;
    const blank = lines.findIndex((l) => !l.itemId);
    const line: PickLine = { ...(blank >= 0 ? lines[blank] : newLine()), itemId: o.itemId, condition: cond ?? defaultCond(o), qty: String(qty) };
    onChange(blank >= 0 ? lines.map((l, i) => (i === blank ? line : l)) : [...lines, line]);
  }
  function remove(o: PickOption) {
    const rest = lines.filter((l) => !matches(l, o));
    onChange(rest.length ? rest : [newLine()]);
  }
  const patch = (key: string, p: Partial<PickLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...p } : l)));

  function addKit(k: PickerKit) {
    let next = [...lines];
    let added = 0;
    for (const kl of k.lines) {
      const o = fromBalance ? options.find((x) => x.itemId === kl.itemId && x.condition === kl.condition) : options.find((x) => x.itemId === kl.itemId);
      if (!o) continue;
      if (next.some((l) => l.itemId && matches(l, o))) continue;
      const blank = next.findIndex((l) => !l.itemId);
      const line: PickLine = { ...(blank >= 0 ? next[blank] : newLine()), itemId: o.itemId, condition: kl.condition, qty: String(kl.qty) };
      next = blank >= 0 ? next.map((l, i) => (i === blank ? line : l)) : [...next, line];
      added++;
    }
    if (added) onChange(next);
  }

  const byKind = useMemo(() => sorted.filter((o) => kind === null || kind === "all" || kindOf(o) === kind), [sorted, kind]);
  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of byKind) m.set(o.group ?? NO_GROUP, (m.get(o.group ?? NO_GROUP) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "ar"));
  }, [byKind]);
  const rows = group ? byKind.filter((o) => (o.group ?? NO_GROUP) === group) : [];
  const found = useMemo(() => {
    const t = q.trim();
    return t ? sorted.filter((o) => o.name.includes(t)).slice(0, 30) : [];
  }, [sorted, q]);
  const recentOptions = useMemo(() => sorted.filter((o) => rank(o) < 999).slice(0, 6), [sorted, recent]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!options.length) return <p className="rounded-md border border-dashed p-4 text-center text-muted-foreground">لا توجد مواد متاحة هنا.</p>;

  // a render helper (not a component): a component declared here would remount on every keystroke and steal the focus
  const renderCard = (o: PickOption) => {
    const l = lineOf(o);
    const bal = l ? balanceOf(o, l.condition) : totalOf(o);
    const zero = bal !== undefined && bal <= 0;
    const qty = l ? toNumber(l.qty) : 0;
    const over = l && bal !== undefined && qty > bal;
    return (
      <li key={keyOf(o)} className={cn("rounded-xl border bg-card p-3", l && "border-success bg-success/5", zero && !l && "bg-muted/40 text-muted-foreground")}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-lg font-bold leading-snug">{o.name}</p>
            <p className="text-sm text-muted-foreground">
              {o.condition ? `${CONDITION_UI[o.condition].label} · ` : ""}
              {bal !== undefined ? (zero ? "لا يوجد رصيد" : `المتاح ${formatNumber(bal)} ${o.unit}`) : o.unit}
            </p>
          </div>
          {l ? (
            <button type="button" aria-label={`حذف ${o.name}`} className="grid size-11 shrink-0 place-items-center rounded-lg text-danger hover:bg-danger/10" onClick={() => remove(o)}>
              <Trash2 className="size-5" />
            </button>
          ) : (
            <Button type="button" variant={zero ? "outline" : "default"} className="shrink-0" aria-label={`إضافة ${o.name}`} onClick={() => add(o)}>
              <Plus />
              إضافة
            </Button>
          )}
        </div>
        {zero && !l && (
          <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-warning-foreground" style={{ color: "color-mix(in oklch, var(--warning), black 30%)" }}>
            <TriangleAlert className="size-4 shrink-0" aria-hidden />
            ما في رصيد مسجّل. يمكنك إضافتها وسيظهر تحذير.
          </p>
        )}
        {l && (
          <div className="mt-3 space-y-3">
            <QtyStepper label={`كمية ${o.name}`} value={Number.isNaN(qty) ? 0 : qty} min={1} decimal={o.decimal} onChange={(n) => patch(l.key, { qty: String(n) })} />
            {!fromBalance && (
              <div className={cn("grid gap-2", isTool(o) ? "grid-cols-2" : "grid-cols-3")} role="radiogroup" aria-label={`حالة ${o.name}`}>
                {COND_ALL.filter((c) => !isTool(o) || c.key !== "new").map((c) => (
                  <button key={c.key} type="button" role="radio" aria-checked={l.condition === c.key} onClick={() => patch(l.key, { condition: c.key })}
                    className={cn("h-12 rounded-lg border-2 font-bold", l.condition === c.key ? c.on : "bg-card text-muted-foreground")}>
                    {CONDITION_UI[c.key].label}
                  </button>
                ))}
              </div>
            )}
            {over && (
              <p role="status" className="flex items-center gap-1.5 rounded-md bg-warning/15 p-2 text-sm font-medium" style={{ color: "color-mix(in oklch, var(--warning), black 30%)" }}>
                <TriangleAlert className="size-4 shrink-0" />
                الكمية أكبر من الرصيد المسجّل ({formatNumber(bal!)})
              </p>
            )}
          </div>
        )}
      </li>
    );
  };
  const cards = (list: PickOption[]) => (
    <ul className="grid gap-3 md:grid-cols-2">
      {list.map((o) => renderCard(o))}
    </ul>
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input aria-label="بحث في المواد" placeholder="ابحث عن مادة…" className="h-12 ps-10 text-base" value={q} onChange={(e) => setQ(e.target.value)} />
        {q && (
          <button type="button" aria-label="مسح البحث" className="absolute end-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-md hover:bg-muted" onClick={() => setQ("")}>
            <X className="size-5" />
          </button>
        )}
      </div>

      {q.trim() ? (
        found.length ? cards(found) : <p className="rounded-md border border-dashed p-4 text-center text-muted-foreground">لا نتائج لهذا الاسم.</p>
      ) : kind === null ? (
        <div className="space-y-4">
          <ul className="grid grid-cols-3 gap-3" aria-label="نوع المادة">
            {KINDS.map(({ key, label, icon: Icon }) => (
              <li key={key}>
                <button type="button" onClick={() => { setKind(key); setGroup(null); }} className="flex h-28 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 bg-card text-lg font-bold hover:bg-muted">
                  <Icon className="size-8 text-primary" aria-hidden />
                  {label}
                </button>
              </li>
            ))}
          </ul>
          {kits.length > 0 && (
            <section className="space-y-2">
              <h3 className="flex items-center gap-2 font-bold"><Layers className="size-5" aria-hidden />قوائم جاهزة</h3>
              <ul className="grid grid-cols-2 gap-2">
                {kits.map((k) => (
                  <li key={k.id}>
                    <button type="button" onClick={() => addKit(k)} className="flex min-h-14 w-full flex-col items-start justify-center rounded-xl border bg-card p-3 text-start hover:bg-muted">
                      <span className="font-bold">{k.name}</span>
                      <span className="text-sm text-muted-foreground">{formatNumber(k.lines.length)} صنف · إضافة بلمسة واحدة</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {recentOptions.length > 0 && (
            <section className="space-y-2">
              <h3 className="flex items-center gap-2 font-bold"><History className="size-5" aria-hidden />الأحدث عندك</h3>
              {cards(recentOptions)}
            </section>
          )}
        </div>
      ) : group === null ? (
        <div className="space-y-3">
          <button type="button" className="inline-flex min-h-11 items-center gap-1 font-medium text-primary" onClick={() => setKind(null)}>
            <ArrowRight className="size-5" aria-hidden />
            رجوع
          </button>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {groups.map(([g, n]) => {
              const Icon = groupIcon(g);
              return (
                <li key={g}>
                  <button type="button" onClick={() => setGroup(g)} className="flex min-h-28 w-full flex-col items-center justify-center gap-1.5 rounded-xl border bg-card p-3 text-center hover:bg-muted">
                    <Icon className="size-8 text-primary" aria-hidden />
                    <span className="font-bold leading-tight">{g}</span>
                    <span className="text-sm text-muted-foreground">{formatNumber(n)} صنف</span>
                  </button>
                </li>
              );
            })}
            {!groups.length && <li className="col-span-full text-muted-foreground">لا مواد من هذا النوع.</li>}
          </ul>
        </div>
      ) : (
        <div className="space-y-3">
          <button type="button" className="inline-flex min-h-11 items-center gap-1 font-medium text-primary" onClick={() => setGroup(null)}>
            <ArrowRight className="size-5" aria-hidden />
            كل المجموعات
          </button>
          <p className="text-lg font-bold">{group}</p>
          {cards(rows)}
        </div>
      )}

      <section data-testid="basket" aria-label="السلة" className="space-y-2">
        <p className="flex items-center gap-2 font-bold">
          <ShoppingBasket className="size-5" aria-hidden />
          السلة
          <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-primary px-2 text-sm text-primary-foreground" aria-label={`عدد الأصناف ${chosen.length}`}>
            {formatNumber(chosen.length)}
          </span>
        </p>
        {!chosen.length ? (
          <p className="rounded-md border border-dashed p-3 text-center text-muted-foreground">لم تُختر مواد بعد.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {chosen.map((l) => {
              const o = optionOf(l);
              return (
                <li key={l.key} className="flex items-center justify-between gap-3 p-3">
                  <span className="min-w-0 font-medium">{o?.name ?? "—"}<span className="block text-sm text-muted-foreground">{CONDITION_UI[l.condition].label}</span></span>
                  <span className="shrink-0 font-bold tabular-nums">{formatNumber(toNumber(l.qty) || 0)} {o?.unit}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {onNext && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t bg-background/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
          <Button type="button" size="block" variant="success" className="h-14 text-lg" disabled={!chosen.length} onClick={onNext}>
            {nextLabel} ({formatNumber(chosen.length)})
            <ChevronLeft />
          </Button>
        </div>
      )}
    </div>
  );
}
