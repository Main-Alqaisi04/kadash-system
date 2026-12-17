"use client";

import Link from "next/link";
import { TILES, DEFAULT_TILES } from "@/lib/dashboard/tiles";
import type { DashNumbers } from "@/lib/data/dashboard-v3";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE = {
  danger: "border-danger/40 bg-danger/10 text-danger",
  warning: "border-warning/50 bg-warning/15 text-[color-mix(in_oklch,var(--warning),black_30%)]",
  info: "border-primary/30 bg-primary-soft text-primary",
  success: "border-success/40 bg-success/10 text-success",
} as const;

/** Compact number tiles (FIXES_R1 79): 3 per row on the phone, 4-6 on wide screens. Which tiles show is the admin's choice. */
export function NumberTiles({ numbers, tiles }: { numbers: DashNumbers; tiles?: string[] }) {
  const keys = tiles?.length ? tiles : DEFAULT_TILES;
  const list = keys.map((k) => TILES.find((t) => t.key === k)).filter((t): t is (typeof TILES)[number] => !!t);
  return (
    <div className="grid grid-cols-3 gap-2 md:grid-cols-4 xl:grid-cols-6" data-testid="four-numbers">
      {list.map((t) => {
        const v = t.value(numbers);
        return (
          <Link key={t.key} href={t.href} className={cn("flex min-h-[4.5rem] flex-col justify-between rounded-lg border-2 px-2.5 py-2", TONE[t.tone(v)])}>
            <span className="flex items-start gap-1.5 text-[13px] leading-tight font-bold">
              <t.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t.label}
            </span>
            <span className="text-2xl leading-none font-bold tabular-nums">{formatNumber(v)}</span>
          </Link>
        );
      })}
    </div>
  );
}

/** Edit mode: choose and order the tiles (up/down arrows work on the phone too). */
export function TilePicker({ tiles, onChange }: { tiles: string[]; onChange: (t: string[]) => void }) {
  const keys = tiles.length ? tiles : DEFAULT_TILES;
  const move = (k: string, d: -1 | 1) => {
    const i = keys.indexOf(k);
    const j = i + d;
    if (j < 0 || j >= keys.length) return;
    const n = [...keys];
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
  };
  return (
    <div className="rounded-lg border border-dashed bg-muted/40 p-2" data-testid="tile-picker">
      <p className="mb-1.5 text-sm font-bold">اختر الأرقام التي تظهر</p>
      <ul className="space-y-1">
        {[...keys.map((k) => TILES.find((t) => t.key === k)!).filter(Boolean), ...TILES.filter((t) => !keys.includes(t.key))].map((t) => {
          const on = keys.includes(t.key);
          return (
            <li key={t.key} className="flex items-center gap-1.5">
              <button type="button" role="switch" aria-checked={on} onClick={() => onChange(on ? keys.filter((k) => k !== t.key) : [...keys, t.key])}
                className={cn("flex h-10 flex-1 items-center gap-2 rounded-md border px-2 text-start text-sm", on ? "border-primary bg-primary-soft text-primary" : "bg-card text-muted-foreground")}>
                <t.icon className="size-4" aria-hidden />
                {t.label}
              </button>
              {on && (
                <>
                  <button type="button" aria-label={`رفع ${t.label}`} onClick={() => move(t.key, -1)} className="size-9 rounded-md border bg-card">↑</button>
                  <button type="button" aria-label={`خفض ${t.label}`} onClick={() => move(t.key, 1)} className="size-9 rounded-md border bg-card">↓</button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
