"use client";

import { useState } from "react";
import { CheckCheck, Search } from "lucide-react";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { closeIncidentAction, investigateIncidentAction } from "@/app/(app)/report/actions";
import { selectClass } from "@/components/custody/line-picker";
import { RESOLUTION_UI, type IncidentKind, type IncidentStatus } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";

type Res = "written_off" | "found" | "no_action";

/** Investigate / close an incident. Shortages resolve against فاقد قيد التحقيق; damaged and lost need the holder to deduct from. */
export function IncidentActions({ id, kind, status, holders }: { id: string; kind: IncidentKind; status: IncidentStatus; holders: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [resolution, setResolution] = useState<Res>(kind === "shortage" ? "written_off" : "no_action");
  const [holder, setHolder] = useState("");
  const [condition, setCondition] = useState("used");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useAction();
  if (status === "closed") return null;

  const choices: Res[] = kind === "shortage" ? ["written_off", "found"] : kind === "rejected" ? ["no_action"] : ["written_off", "no_action"];
  const needsHolder = resolution === "written_off" && (kind === "damaged" || kind === "lost");

  function submit() {
    setError(null);
    if (!note.trim()) return setError("اكتب ملاحظة الإغلاق.");
    if (needsHolder && !holder) return setError("اختر صاحب العهدة الذي تُخصم منه المادة.");
    run(
      () => closeIncidentAction({ id, resolution, holder: needsHolder ? holder : null, condition: needsHolder ? condition : null, note }),
      (d) => (d?.pending ? "أُرسل الإغلاق للاعتماد ✓" : "تم إغلاق البلاغ ✓"),
      () => setOpen(false),
    );
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {status === "open" && (
          <Button variant="outline" disabled={pending} onClick={() => run(() => investigateIncidentAction(id), "البلاغ قيد التحقيق.")}>
            <Search className="size-5" />
            بدء التحقيق
          </Button>
        )}
        <Button variant="success" onClick={() => setOpen(true)}>
          <CheckCheck className="size-5" />
          إغلاق البلاغ
        </Button>
      </div>
      <FormSheet open={open} onOpenChange={setOpen} title="إغلاق البلاغ" description="القرار يُسجَّل، وإن كان له أثر على الرصيد فبحركة تصحيح لا بتعديل." onSubmit={submit} pending={pending} submitLabel="إغلاق البلاغ">
        <Field label="القرار" required>
          <select className={selectClass} value={resolution} onChange={(e) => setResolution(e.target.value as Res)} aria-label="القرار">
            {choices.map((c) => (
              <option key={c} value={c}>
                {c === "found" ? "عُثر عليه، يعود للمُسلِّم" : c === "written_off" ? "شطب من الرصيد" : RESOLUTION_UI[c]}
              </option>
            ))}
          </select>
        </Field>
        {needsHolder && (
          <>
            <Field label="تُخصم من عهدة" required>
              <select className={selectClass} value={holder} onChange={(e) => setHolder(e.target.value)} aria-label="العهدة">
                <option value="">اختر…</option>
                {holders.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="حالة المادة في العهدة">
              <select className={selectClass} value={condition} onChange={(e) => setCondition(e.target.value)} aria-label="الحالة">
                <option value="new">جديد</option>
                <option value="used">مستعمل</option>
                <option value="damaged">تالف</option>
              </select>
            </Field>
          </>
        )}
        <Field label="ملاحظة" required>
          <Textarea rows={3} aria-label="ملاحظة الإغلاق" value={note} onChange={(e) => setNote(e.target.value)} placeholder="ما الذي تبيّن؟" />
        </Field>
        {error && (
          <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
            {error}
          </p>
        )}
      </FormSheet>
    </>
  );
}
