"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { toNumber } from "@/lib/digits";
import { cn } from "@/lib/utils";

/**
 * V3 R1-E.21: big − / + buttons with an optional typed number (Arabic digits accepted, numeric keypad).
 * `max` is never exceeded (a receiver can never confirm more than was sent).
 */
export function QtyStepper({
  value,
  onChange,
  min = 0,
  max,
  decimal = false,
  label,
  className,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  decimal?: boolean;
  label: string;
  className?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min, decimal ? n : Math.round(n)));
  const step = (d: number) => {
    setText(null);
    onChange(clamp(Math.round((value + d) * 1000) / 1000));
  };
  return (
    <div className={cn("flex items-center gap-2", className)} role="group" aria-label={label}>
      <button type="button" aria-label={`إنقاص ${label}`} disabled={value <= min} onClick={() => step(-1)}
        className="grid size-12 shrink-0 place-items-center rounded-lg border bg-card text-xl hover:bg-muted active:scale-95 disabled:opacity-40">
        <Minus aria-hidden />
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
        className="h-12 min-w-0 flex-1 rounded-lg border bg-background text-center text-xl font-bold tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      <button type="button" aria-label={`زيادة ${label}`} disabled={max !== undefined && value >= max} onClick={() => step(1)}
        className="grid size-12 shrink-0 place-items-center rounded-lg border bg-card text-xl hover:bg-muted active:scale-95 disabled:opacity-40">
        <Plus aria-hidden />
      </button>
    </div>
  );
}
