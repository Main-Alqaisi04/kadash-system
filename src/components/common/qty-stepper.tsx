"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { toNumber } from "@/lib/digits";
import { cn } from "@/lib/utils";

/**
 * − / + buttons with a typed number (Arabic digits accepted, numeric keypad) and quick chips 1 · 5 · 10 · الكل
 * (chips show only while the number field is focused, so a row never grows by itself).
 * `max` is never exceeded (a receiver can never confirm more than was sent). `compact` = row size (36px).
 */
export function QtyStepper({
  value,
  onChange,
  min = 0,
  max,
  decimal = false,
  label,
  className,
  compact = false,
  chips = false,
  all,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  decimal?: boolean;
  label: string;
  className?: string;
  compact?: boolean;
  chips?: boolean;
  /** what "الكل" sets (defaults to max) */
  all?: number;
}) {
  const [text, setText] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min, decimal ? n : Math.round(n)));
  const step = (d: number) => {
    setText(null);
    onChange(clamp(Math.round((value + d) * 1000) / 1000));
  };
  const allValue = all ?? max;
  const btn = cn("grid shrink-0 place-items-center rounded-lg border bg-card hover:bg-muted active:scale-95 disabled:opacity-40", compact ? "size-9" : "size-12");
  return (
    <div className={cn("group/qty", className)} role="group" aria-label={label}>
      <div className="flex items-center gap-1.5">
        <button type="button" aria-label={`إنقاص ${label}`} disabled={value <= min} onClick={() => step(-1)} className={btn}>
          <Minus aria-hidden className={compact ? "size-4" : undefined} />
        </button>
        <input
          aria-label={label}
          inputMode={decimal ? "decimal" : "numeric"}
          value={text ?? String(value)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setText(e.target.value);
            const n = toNumber(e.target.value);
            if (!Number.isNaN(n)) onChange(clamp(n));
          }}
          onBlur={() => setText(null)}
          className={cn("min-w-0 rounded-lg border bg-background text-center font-bold tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50", compact ? "h-9 w-14 text-base" : "h-12 flex-1 text-xl")}
        />
        <button type="button" aria-label={`زيادة ${label}`} disabled={max !== undefined && value >= max} onClick={() => step(1)} className={btn}>
          <Plus aria-hidden className={compact ? "size-4" : undefined} />
        </button>
      </div>
      {chips && (
        <div className="mt-1.5 hidden gap-1.5 group-focus-within/qty:flex">
          {[1, 5, 10].map((n) => (
            <button key={n} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onChange(clamp(n))} className="h-8 min-w-10 rounded-full border bg-card px-3 text-sm font-medium hover:bg-muted">
              {n}
            </button>
          ))}
          {allValue !== undefined && allValue > 0 && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onChange(clamp(allValue))} className="h-8 rounded-full border bg-card px-3 text-sm font-medium hover:bg-muted">
              الكل
            </button>
          )}
        </div>
      )}
    </div>
  );
}
