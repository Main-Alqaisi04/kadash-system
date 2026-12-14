"use client";

import { useState, useTransition } from "react";
import { ArrowLeftRight, Flame, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { consumeAction } from "@/app/(app)/custody/actions";
import type { HolderStock, Receiver } from "@/lib/data/transfers";
import { newLine, selectClass, type PickLine } from "./line-picker";
import { ItemPicker } from "./item-picker";
import { SendSheet } from "./send-form";

type Mode = "handover" | "return" | "consume";

/**
 * "سلّمت لفلان" / "أرجعت الفائض" / "استهلكت" for one person's or apartment's custody.
 * `chain` links the movement to the operation of a "عهدة مفتوحة" task.
 */
export function CustodyActions({
  holders,
  receivers,
  chain = null,
  compact,
}: {
  holders: HolderStock[];
  receivers: Receiver[];
  chain?: string | null;
  compact?: boolean;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [holderId, setHolderId] = useState(holders[0]?.id ?? "");
  const holder = holders.find((h) => h.id === holderId) ?? holders[0];
  if (!holder) return null;
  const close = () => setMode(null);

  return (
    <>
      {holders.length > 1 && (
        <div className="mb-3 max-w-sm space-y-1">
          <label className="text-sm text-muted-foreground" htmlFor="holder-pick">
            من أي عهدة؟
          </label>
          <select id="holder-pick" className={selectClass} value={holder.id} onChange={(e) => setHolderId(e.target.value)}>
            {holders.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className={compact ? "grid grid-cols-2 gap-2" : "flex flex-wrap gap-2"}>
        <Button type="button" variant="default" onClick={() => setMode("handover")}>
          <ArrowLeftRight className="size-5" />
          سلّمت لفلان
        </Button>
        <Button type="button" variant="outline" onClick={() => setMode("return")}>
          <Undo2 className="size-5" />
          إرجاع فائض
        </Button>
        {holder.consumeOptions.length > 0 && (
          <Button type="button" variant="outline" onClick={() => setMode("consume")}>
            <Flame className="size-5" />
            استهلكت
          </Button>
        )}
      </div>


      {(mode === "handover" || mode === "return") && (
        <SendSheet
          open
          onOpenChange={(o) => !o && close()}
          mode={mode}
          fromHolder={holder.id}
          options={holder.options}
          receivers={receivers}
          chain={chain}
          onDone={close}
        />
      )}
      {mode === "consume" && <ConsumeSheet holder={holder} onClose={close} />}
    </>
  );
}

function ConsumeSheet({ holder, onClose }: { holder: HolderStock; onClose: () => void }) {
  const [lines, setLines] = useState<PickLine[]>([newLine()]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="تسجيل استهلاك"
      description="الكمية التي استُخدمت فعلاً. تُخصم من عهدتك مباشرة (للمواد المستهلكة فقط)."
      onSubmit={() => {
        setError(null);
        start(async () => {
          const res = await consumeAction({ holderId: holder.id, lines: lines.map((l) => ({ itemId: l.itemId, condition: l.condition, qty: l.qty })), notes });
          if (!res.ok) return setError(res.error);
          toast.success(`تم تسجيل الاستهلاك ${res.data?.docNo ?? ""}`);
          onClose();
        });
      }}
      pending={pending}
      submitLabel="سجّلت الاستهلاك"
    >
      <Field label="المواد" required>
        <ItemPicker options={holder.consumeOptions} lines={lines} onChange={setLines} fromBalance />
      </Field>
      <Field label="ملاحظة">
        <Textarea rows={2} aria-label="ملاحظة" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {error && (
        <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
          {error}
        </p>
      )}
    </FormSheet>
  );
}
