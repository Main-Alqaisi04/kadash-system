"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createRequestAction, previewRequestAction, type Preview } from "@/app/(app)/requests/actions";
import { selectClass } from "@/components/custody/line-picker";
import type { ItemOption, RequestTarget } from "@/lib/data/waste";
import { formatNumber } from "@/lib/format";
import { COLOR_UI } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";
import { ColorBadge } from "./color-badge";

type Row = { key: number; itemId: string; qty: string };
let seq = 0;
const blank = (): Row => ({ key: ++seq, itemId: "", qty: "" });
const BAR = { green: "bg-success/10 border-success", yellow: "bg-warning/15 border-warning", red: "bg-danger/10 border-danger", none: "bg-muted border-border" } as const;

/** New material request. The color of each line is recomputed on every change (live indicator). */
export function NewRequest({ targets, items, label = "طلب مواد جديد" }: { targets: RequestTarget[]; items: ItemOption[]; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [rows, setRows] = useState<Row[]>([blank()]);
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const tick = useRef(0);
  const t = targets.find((x) => `${x.scope}|${x.id}` === target);

  useEffect(() => {
    const mine = ++tick.current;
    if (!t) return;
    const handle = setTimeout(async () => {
      const res = await previewRequestAction({ scope: t.scope, id: t.id }, rows);
      if (mine === tick.current && res.ok) setPreview(res.data ?? null);
    }, 250);
    return () => clearTimeout(handle);
  }, [t, rows]);

  const patch = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const lineOf = (itemId: string) => preview?.lines.find((l) => l.itemId === itemId);
  const worst = preview?.color ?? "none";

  async function submit() {
    setError(null);
    if (!t) return setError("اختر الشقة أو الطابق.");
    setPending(true);
    const res = await createRequestAction({ scope: t.scope, id: t.id }, rows, note);
    setPending(false);
    if (!res.ok) return setError(res.error);
    const d = res.data!;
    toast.success(d.status === "approved" ? `تم اعتماد الطلب ${d.docNo} تلقائياً وأُرسل للمستودع.` : `أُرسل الطلب ${d.docNo} للاعتماد (${COLOR_UI[d.color].label}).`);
    setOpen(false);
    setRows([blank()]);
    setNote("");
    setTarget("");
    router.push(`/requests/${d.id}`);
  }

  return (
    <>
      <Button variant="success" onClick={() => setOpen(true)}>
        <Plus className="size-5" />
        {label}
      </Button>
      <FormSheet open={open} onOpenChange={setOpen} title="طلب مواد" description="يظهر لون كل مادة فور إدخال الكمية. الأخضر يمر بلا اعتماد، والأصفر والأحمر يحتاجان اعتماداً." onSubmit={submit} pending={pending} submitLabel="إرسال الطلب" wide>
        <Field label="الشقة أو الطابق" required>
          <select className={selectClass} value={target} onChange={(e) => setTarget(e.target.value)} aria-label="الشقة أو الطابق">
            <option value="">اختر…</option>
            {targets.map((x) => (
              <option key={`${x.scope}|${x.id}`} value={`${x.scope}|${x.id}`}>
                {x.label}
              </option>
            ))}
          </select>
        </Field>
        <div className="space-y-3">
          {rows.map((r) => {
            const l = lineOf(r.itemId);
            const color = l && Number(r.qty) > 0 ? l.color : "none";
            const unit = items.find((i) => i.id === r.itemId)?.unit;
            return (
              <div key={r.key} className={cn("space-y-2 rounded-lg border p-3", BAR[color])} data-color={color}>
                <select className={selectClass} value={r.itemId} onChange={(e) => patch(r.key, { itemId: e.target.value })} aria-label="المادة">
                  <option value="">اختر المادة…</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <Input type="number" inputMode="decimal" min={0} step="any" aria-label={`الكمية${unit ? ` (${unit})` : ""}`} placeholder={`الكمية${unit ? ` (${unit})` : ""}`} value={r.qty} onChange={(e) => patch(r.key, { qty: e.target.value })} />
                  {rows.length > 1 && (
                    <Button type="button" variant="outline" aria-label="حذف السطر" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                      <Trash2 className="size-5" />
                    </Button>
                  )}
                </div>
                {l && Number(r.qty) > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
                    <ColorBadge color={l.color} pct={l.pct} />
                    {l.expected != null ? (
                      <span className="text-muted-foreground">
                        المتوقع {formatNumber(l.expected)} · طُلب سابقاً {formatNumber(l.cumBefore)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">لا توجد قاعدة استهلاك لهذه المادة.</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          <Button type="button" variant="outline" onClick={() => setRows((rs) => [...rs, blank()])}>
            <Plus className="size-5" />
            إضافة مادة
          </Button>
        </div>
        {t && worst !== "none" && (
          <p className={cn("rounded-md border p-3 font-bold", BAR[worst])} data-worst={worst}>
            {worst === "green" ? "ضمن المعدل: يُعتمد تلقائياً." : worst === "yellow" ? "تجاوز بسيط: يحتاج اعتماداً قبل التسليم." : "تجاوز كبير: يحتاج اعتماداً وسيُبلَّغ الأدمن والمدير فوراً."}
          </p>
        )}
        <Field label="ملاحظة">
          <Textarea rows={2} aria-label="ملاحظة" value={note} onChange={(e) => setNote(e.target.value)} />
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
