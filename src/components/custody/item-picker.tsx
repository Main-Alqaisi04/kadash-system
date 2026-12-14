"use client";

import { useMemo, useState } from "react";
import { CheckSquare, ChevronRight, Minus, Plus, Search, ShoppingBasket, Square, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Condition } from "@/lib/import/normalize";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";
import { newLine, type PickLine, type PickOption } from "./line-picker";

const FILTERS = [
  { key: "all", label: "الكل" },
  { key: "tool", label: "عدة" },
  { key: "consumable", label: "مواد" },
  { key: "asset", label: "أصول" },
] as const;
const CONDS: Condition[] = ["new", "used", "damaged"];
const NO_GROUP = "بدون مجموعة";

/**
 * V2 B2: one picker for every custody form. Two ways in: search by name, or "قائمة اختيار" (filter عدة/مواد/الكل →
 * group tiles → checkbox rows). Everything chosen lands in ONE basket (quantity ± and condition per line, count badge).
 * `fromBalance`: options are balances (item + condition fixed). A quantity above the recorded balance only warns:
 * the block is a setting the admin may turn on (the server then refuses).
 */
export function ItemPicker({
  options,
  lines,
  onChange,
  fromBalance,
}: {
  options: PickOption[];
  lines: PickLine[];
  onChange: (lines: PickLine[]) => void;
  fromBalance: boolean;
  addLabel?: string;
}) {
  const [mode, setMode] = useState<"search" | "list" | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [group, setGroup] = useState<string | null>(null);
  const keyOf = (o: PickOption) => `${o.itemId}|${o.condition ?? ""}`;
  const chosen = lines.filter((l) => l.itemId);
  const optionOf = (l: PickLine) => options.find((o) => (fromBalance ? o.itemId === l.itemId && o.condition === l.condition : o.itemId === l.itemId));
  const isChosen = (o: PickOption) => chosen.some((l) => (fromBalance ? l.itemId === o.itemId && l.condition === o.condition : l.itemId === o.itemId));

  function add(o: PickOption) {
    if (isChosen(o)) return;
    const blank = lines.findIndex((l) => !l.itemId);
    const line: PickLine = { ...(blank >= 0 ? lines[blank] : newLine()), itemId: o.itemId, condition: o.condition ?? "new", qty: "1" };
    onChange(blank >= 0 ? lines.map((l, i) => (i === blank ? line : l)) : [...lines, line]);
  }
  function remove(o: PickOption) {
    const rest = lines.filter((l) => !(fromBalance ? l.itemId === o.itemId && l.condition === o.condition : l.itemId === o.itemId));
    onChange(rest.length ? rest : [newLine()]);
  }
  const toggle = (o: PickOption) => (isChosen(o) ? remove(o) : add(o));
  const patch = (key: string, p: Partial<PickLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const step = (l: PickLine, d: number) => patch(l.key, { qty: String(Math.max(0, (Number(l.qty) || 0) + d)) });

  const byFilter = useMemo(() => options.filter((o) => filter === "all" || (o.itemClass ?? "consumable") === filter), [options, filter]);
  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of byFilter) m.set(o.group ?? NO_GROUP, (m.get(o.group ?? NO_GROUP) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "ar"));
  }, [byFilter]);
  const rows = group ? byFilter.filter((o) => (o.group ?? NO_GROUP) === group) : [];
  const found = useMemo(() => {
    const t = q.trim();
    return t ? options.filter((o) => o.name.includes(t)).slice(0, 12) : [];
  }, [options, q]);

  if (!options.length) return <p className="rounded-md border border-dashed p-4 text-center text-muted-foreground">لا توجد مواد متاحة هنا.</p>;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="طريقة اختيار المواد">
        <Button type="button" role="tab" aria-selected={mode === "search"} variant={mode === "search" ? "default" : "outline"} onClick={() => setMode(mode === "search" ? null : "search")}>
          <Search className="size-5" />
          بحث
        </Button>
        <Button type="button" role="tab" aria-selected={mode === "list"} variant={mode === "list" ? "default" : "outline"} onClick={() => { setMode(mode === "list" ? null : "list"); setGroup(null); }}>
          <ShoppingBasket className="size-5" />
          قائمة اختيار
        </Button>
      </div>

      {mode === "search" && (
        <div className="space-y-2 rounded-lg border bg-card p-3">
          <Input autoFocus placeholder="اكتب اسم المادة…" aria-label="بحث في المواد" value={q} onChange={(e) => setQ(e.target.value)} />
          {q.trim() && !found.length && <p className="text-sm text-muted-foreground">لا نتائج.</p>}
          <ul className="divide-y">
            {found.map((o) => (
              <li key={keyOf(o)}>
                <button type="button" className="flex min-h-12 w-full items-center gap-2 py-2 text-start" onClick={() => { add(o); setQ(""); }}>
                  {isChosen(o) ? <CheckSquare className="size-5 text-success" /> : <Plus className="size-5 text-primary" />}
                  <span className="flex-1">
                    {o.name}
                    {o.condition ? <span className="text-muted-foreground"> — {CONDITION_UI[o.condition].label}</span> : null}
                  </span>
                  <span className="text-sm text-muted-foreground">{o.max != null ? `المتاح ${formatNumber(o.max)} ` : ""}{o.unit}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {mode === "list" && (
        <div className="space-y-3 rounded-lg border bg-card p-3">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="نوع المادة">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" role="radio" aria-checked={filter === f.key} onClick={() => { setFilter(f.key); setGroup(null); }} className={cn("h-11 rounded-full border px-4 font-medium", filter === f.key ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}>
                {f.label}
              </button>
            ))}
          </div>
          {!group ? (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {groups.map(([g, n]) => (
                <li key={g}>
                  <button type="button" onClick={() => setGroup(g)} className="flex min-h-16 w-full flex-col items-start justify-center rounded-lg border bg-background p-3 text-start hover:bg-muted">
                    <span className="font-bold">{g}</span>
                    <span className="text-sm text-muted-foreground">{formatNumber(n)} صنف</span>
                  </button>
                </li>
              ))}
              {!groups.length && <li className="col-span-full text-muted-foreground">لا مواد من هذا النوع.</li>}
            </ul>
          ) : (
            <div className="space-y-2">
              <button type="button" className="inline-flex min-h-11 items-center gap-1 text-primary" onClick={() => setGroup(null)}>
                <ChevronRight className="size-5" />
                كل المجموعات
              </button>
              <p className="font-bold">{group}</p>
              <ul className="divide-y">
                {rows.map((o) => (
                  <li key={keyOf(o)}>
                    <button type="button" role="checkbox" aria-checked={isChosen(o)} className="flex min-h-12 w-full items-center gap-2 py-2 text-start" onClick={() => toggle(o)}>
                      {isChosen(o) ? <CheckSquare className="size-6 text-success" /> : <Square className="size-6 text-muted-foreground" />}
                      <span className="flex-1">
                        {o.name}
                        {o.condition ? <span className="text-muted-foreground"> — {CONDITION_UI[o.condition].label}</span> : null}
                      </span>
                      <span className="text-sm text-muted-foreground">{o.max != null ? `المتاح ${formatNumber(o.max)} ` : ""}{o.unit}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Button type="button" variant="success" className="w-full" onClick={() => setMode(null)}>
            تم ({formatNumber(chosen.length)})
          </Button>
        </div>
      )}

      <div className="space-y-2" data-testid="basket">
        <p className="flex items-center gap-2 font-bold">
          <ShoppingBasket className="size-5" />
          السلة
          <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-primary px-2 text-sm text-primary-foreground" aria-label={`عدد الأصناف ${chosen.length}`}>
            {formatNumber(chosen.length)}
          </span>
        </p>
        {!chosen.length && <p className="rounded-md border border-dashed p-3 text-center text-muted-foreground">لم تُختر مواد بعد. استعمل «بحث» أو «قائمة اختيار».</p>}
        {chosen.length > 0 && (
          <div className="hidden gap-3 rounded-md bg-muted px-3 py-2 text-sm font-medium text-muted-foreground md:grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_9.5rem_4.5rem_minmax(0,8rem)_2.75rem]" aria-hidden>
            <span>اسم المادة</span>
            <span>النوع والشكل</span>
            <span>الكمية</span>
            <span>الوحدة</span>
            <span>الحالة (سليم/تالف)</span>
            <span />
          </div>
        )}
        {chosen.map((l) => {
          const o = optionOf(l);
          const qty = Number(l.qty);
          const over = o?.max != null && qty > o.max;
          return (
            <div key={l.key} className="space-y-2 rounded-lg border bg-card p-3 md:grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_9.5rem_4.5rem_minmax(0,8rem)_2.75rem] md:items-center md:gap-3 md:space-y-0 md:rounded-md md:p-2 md:px-3">
              <div className="flex items-start gap-2 md:contents">
                <p className="flex-1 font-medium md:flex-none">
                  {o?.name ?? "—"}
                  <span className="block text-sm text-muted-foreground">{o?.max != null ? `المتاح ${formatNumber(o.max)} ${o.unit}` : o?.unit}</span>
                </p>
                <span className="hidden text-muted-foreground md:block">{o?.group ?? "—"}</span>
                <button type="button" aria-label="حذف المادة" className="inline-flex size-11 items-center justify-center rounded-md text-danger hover:bg-danger/10 md:order-last" onClick={() => o ? remove(o) : onChange(lines.filter((x) => x.key !== l.key))}>
                  <Trash2 className="size-5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 md:contents">
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="أنقص" className="inline-flex size-11 items-center justify-center rounded-md border hover:bg-muted" onClick={() => step(l, -1)}>
                    <Minus className="size-5" />
                  </button>
                  <Input type="number" inputMode={o?.decimal ? "decimal" : "numeric"} min={0} step={o?.decimal ? "any" : "1"} aria-label="الكمية" className="w-24 text-center" aria-invalid={over || undefined} value={l.qty} onChange={(e) => patch(l.key, { qty: e.target.value })} />
                  <button type="button" aria-label="زِد" className="inline-flex size-11 items-center justify-center rounded-md border hover:bg-muted" onClick={() => step(l, 1)}>
                    <Plus className="size-5" />
                  </button>
                </div>
                <span className="hidden md:block">{o?.unit}</span>
                {fromBalance ? (
                  <span className="hidden md:block">{l.condition ? CONDITION_UI[l.condition].label : "—"}</span>
                ) : (
                  <div className="flex gap-1" role="radiogroup" aria-label="الحالة">
                    {CONDS.map((c) => (
                      <button key={c} type="button" role="radio" aria-checked={l.condition === c} onClick={() => patch(l.key, { condition: c })} className={cn("h-11 rounded-md border px-3 text-sm font-medium", l.condition === c ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}>
                        {CONDITION_UI[c].label}
                      </button>
                    ))}
                  </div>
                )}
                {fromBalance && o?.condition ? <span className="text-sm text-muted-foreground md:hidden">{CONDITION_UI[o.condition].label}</span> : null}
              </div>
              {over && (
                <p role="status" className="flex items-center gap-1.5 rounded-md bg-warning/15 p-2 text-sm font-medium text-[color-mix(in_oklch,var(--warning),black_30%)] md:order-last md:col-span-full">
                  <TriangleAlert className="size-4 shrink-0" />
                  الكمية أكبر من الرصيد المسجّل ({formatNumber(o!.max!)})
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
