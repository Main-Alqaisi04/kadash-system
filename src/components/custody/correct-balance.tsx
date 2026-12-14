"use client";

import { useState } from "react";
import { Wrench } from "lucide-react";
import { correctBalanceAction } from "@/app/(app)/items/actions";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";

/** تصحيح الرصيد: the number is not typed over the old one; a correction movement with a reason is added (V2 B1). */
export function CorrectBalance({ holderId, itemId, condition, name, qty, unit }: { holderId: string; itemId: string; condition: string; name: string; qty: number; unit: string }) {
  const [open, setOpen] = useState(false);
  const [newQty, setNewQty] = useState(String(qty));
  const [reason, setReason] = useState("");
  const [pending, run] = useAction();
  return (
    <>
      <Button variant="outline" size="sm" aria-label={`تصحيح رصيد ${name}`} onClick={() => setOpen(true)}>
        <Wrench className="size-4" />
        تصحيح
      </Button>
      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title={`تصحيح رصيد ${name}`}
        description={`الرصيد المسجّل الآن ${formatNumber(qty)} ${unit}. يُضاف تصحيح جديد ولا تُعدَّل الحركات القديمة.`}
        pending={pending}
        submitLabel="تسجيل التصحيح"
        onSubmit={() => run(() => correctBalanceAction({ holderId, itemId, condition, newQty, reason }), "سُجّل التصحيح ✓", () => setOpen(false))}
      >
        <Field label={`الرصيد الصحيح (${unit})`} required>
          <Input type="number" inputMode="decimal" step="any" value={newQty} onChange={(e) => setNewQty(e.target.value)} />
        </Field>
        <Field label="سبب التصحيح" required>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="جرد، خطأ إدخال…" />
        </Field>
      </FormSheet>
    </>
  );
}
