"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Pencil, TriangleAlert, X } from "lucide-react";
import { correctBalanceAction } from "@/app/(app)/items/actions";
import { StatusBadge } from "@/components/common/status-badge";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

/**
 * FIXES_R1 12 + 58: one compact card per balance. Tap the quantity to correct it in place (the reason is optional; it
 * becomes a new correction movement, never an overwrite). "تعديل" opens the full item edit.
 */
export function StockRow({ holderId, itemId, name, condition, qty, unit, where, canFix }: { holderId: string; itemId: string; name: string; condition: "new" | "used" | "damaged" | "lost"; qty: number; unit: string; where?: string; canFix: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(qty));
  const [pending, run] = useAction();
  const neg = qty < 0;
  const save = () => run(() => correctBalanceAction({ holderId, itemId, condition, newQty: value, reason: "" }), "سُجّل التصحيح ✓", () => setEditing(false));
  return (
    <li className="rounded-lg border bg-card px-3 py-2.5" data-negative={neg || undefined}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium leading-snug">{name}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            <StatusBadge tone={CONDITION_UI[condition].tone} className="h-6 text-xs">{CONDITION_UI[condition].label}</StatusBadge>
            {where}
          </p>
        </div>
        {editing ? (
          <form className="flex shrink-0 items-center gap-1" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <Input autoFocus aria-label={`الرصيد الصحيح لـ ${name}`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="h-10 w-20 text-center font-bold" />
            <button type="submit" disabled={pending} aria-label="حفظ" className="grid size-10 place-items-center rounded-lg bg-success text-white"><Check className="size-5" /></button>
            <button type="button" aria-label="إلغاء" onClick={() => { setEditing(false); setValue(String(qty)); }} className="grid size-10 place-items-center rounded-lg border"><X className="size-5" /></button>
          </form>
        ) : (
          <button type="button" disabled={!canFix} onClick={() => canFix && setEditing(true)} aria-label={`تعديل رصيد ${name}`} className={cn("flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-lg font-bold tabular-nums", neg && "text-danger", canFix && "hover:bg-muted")}>
            {neg && <TriangleAlert className="size-4" aria-hidden />}
            {formatNumber(qty)} <span className="text-sm font-normal text-muted-foreground">{unit}</span>
            {canFix && <Pencil className="size-3.5 text-muted-foreground" aria-hidden />}
          </button>
        )}
      </div>
      {canFix && (
        <Link href={`/items?edit=${itemId}`} className="mt-1 inline-block text-sm font-medium text-primary underline">
          تعديل المادة
        </Link>
      )}
    </li>
  );
}
