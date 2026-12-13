"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Condition } from "@/lib/import/normalize";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";

/** One pickable thing: an item (+ condition when it comes from a balance) with the most that can be sent. */
export type PickOption = {
  itemId: string;
  name: string;
  unit: string;
  /** set when the option comes from a balance: item + condition are one choice */
  condition?: Condition;
  max?: number;
  decimal?: boolean;
};

export type PickLine = { key: string; itemId: string; condition: Condition; qty: string };

let seq = 0;
export const newLine = (): PickLine => ({ key: `l${++seq}`, itemId: "", condition: "new", qty: "" });

export const selectClass =
  "h-12 md:h-10 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 [&>option]:bg-popover [&>option]:text-popover-foreground";

/**
 * Item lines for every custody form. `fromBalance`: options are balances (item + condition fixed, qty capped by what
 * is held). Otherwise options are catalog items and the condition is chosen per line (receiving goods).
 */
export function LinePicker({
  options,
  lines,
  onChange,
  fromBalance,
  addLabel = "إضافة مادة",
}: {
  options: PickOption[];
  lines: PickLine[];
  onChange: (lines: PickLine[]) => void;
  fromBalance: boolean;
  addLabel?: string;
}) {
  const [filter, setFilter] = useState("");
  const shown = useMemo(() => {
    const f = filter.trim();
    return f ? options.filter((o) => o.name.includes(f)) : options;
  }, [options, filter]);
  const keyOf = (o: PickOption) => `${o.itemId}|${o.condition ?? ""}`;
  const patch = (key: string, p: Partial<PickLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...p } : l)));

  if (!options.length) {
    return <p className="rounded-md border border-dashed p-4 text-center text-muted-foreground">لا توجد مواد متاحة هنا.</p>;
  }

  return (
    <div className="space-y-3">
      {options.length > 8 && (
        <Input placeholder="ابحث باسم المادة…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="بحث في المواد" />
      )}
      {lines.map((l, idx) => {
        const current = options.find((o) => (fromBalance ? keyOf(o) === `${l.itemId}|${l.condition}` : o.itemId === l.itemId));
        const list = current && !shown.includes(current) ? [current, ...shown] : shown;
        const max = current?.max;
        const over = max != null && Number(l.qty) > max;
        return (
          <div key={l.key} className="space-y-2 rounded-lg border bg-card p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-muted-foreground">المادة {formatNumber(idx + 1)}</span>
              {lines.length > 1 && (
                <button
                  type="button"
                  aria-label="حذف المادة"
                  className="inline-flex size-10 items-center justify-center rounded-md text-danger hover:bg-danger/10"
                  onClick={() => onChange(lines.filter((x) => x.key !== l.key))}
                >
                  <Trash2 className="size-5" />
                </button>
              )}
            </div>
            <select
              className={selectClass}
              aria-label="المادة"
              value={current ? (fromBalance ? keyOf(current) : current.itemId) : ""}
              onChange={(e) => {
                const o = options.find((x) => (fromBalance ? keyOf(x) === e.target.value : x.itemId === e.target.value));
                if (o) patch(l.key, { itemId: o.itemId, condition: o.condition ?? l.condition });
                else patch(l.key, { itemId: "" });
              }}
            >
              <option value="">اختر المادة…</option>
              {list.map((o) => (
                <option key={keyOf(o)} value={fromBalance ? keyOf(o) : o.itemId}>
                  {o.name}
                  {o.condition ? ` — ${CONDITION_UI[o.condition].label}` : ""}
                  {o.max != null ? ` (المتاح ${formatNumber(o.max)} ${o.unit})` : ` (${o.unit})`}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Input
                  type="number"
                  inputMode={current?.decimal ? "decimal" : "numeric"}
                  min={0}
                  step={current?.decimal ? "0.001" : "1"}
                  max={max}
                  placeholder={`الكمية${current ? ` (${current.unit})` : ""}`}
                  aria-label="الكمية"
                  aria-invalid={over || undefined}
                  value={l.qty}
                  onChange={(e) => patch(l.key, { qty: e.target.value })}
                />
                {over && <p className="mt-1 text-sm text-danger">أكبر من المتاح ({formatNumber(max)})</p>}
              </div>
              {!fromBalance ? (
                <select className={cn(selectClass)} aria-label="الحالة" value={l.condition} onChange={(e) => patch(l.key, { condition: e.target.value as Condition })}>
                  {(["new", "used", "damaged"] as Condition[]).map((c) => (
                    <option key={c} value={c}>
                      {CONDITION_UI[c].label}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="flex items-center text-base text-muted-foreground">
                  {current?.condition ? CONDITION_UI[current.condition].label : ""}
                </div>
              )}
            </div>
          </div>
        );
      })}
      <Button type="button" variant="outline" className="w-full" onClick={() => onChange([...lines, newLine()])}>
        <Plus className="size-5" />
        {addLabel}
      </Button>
    </div>
  );
}
