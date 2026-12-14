"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Plus, Send, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createRequestAction, previewRequestAction, type Preview } from "@/app/(app)/requests/actions";
import { FlowFooter } from "@/components/common/kit";
import { selectClass } from "@/components/custody/line-picker";
import type { ItemOption, RequestTarget } from "@/lib/data/waste";
import { formatNumber } from "@/lib/format";
import { COLOR_UI } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";

type Row = { key: number; itemId: string; qty: string };
let seq = 0;
const blank = (): Row => ({ key: ++seq, itemId: "", qty: "" });
const PILL = {
  green: { cls: "border-success/50 bg-success/10 text-success", text: "أخضر - ضمن الرنج الطبيعي" },
  yellow: { cls: "border-warning/60 bg-warning/15 text-[color-mix(in_oklch,var(--warning),black_30%)]", text: "أصفر - قريب من الحد" },
  red: { cls: "border-danger/50 bg-danger/10 text-danger", text: "أحمر - تجاوز الحد" },
  none: { cls: "border-border bg-muted text-muted-foreground", text: "بدون قاعدة استهلاك" },
} as const;

/** design-refs/02: the material request in one row: apartment/floor, item, quantity with the expected limit under it, live colour indicator. */
export function InlineRequest({ targets, items }: { targets: RequestTarget[]; items: ItemOption[] }) {
  const router = useRouter();
  const [target, setTarget] = useState("");
  const [rows, setRows] = useState<Row[]>([blank()]);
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

  async function submit() {
    setError(null);
    if (!t) return setError("اختر الشقة أو الطابق.");
    setPending(true);
    const res = await createRequestAction({ scope: t.scope, id: t.id }, rows, "");
    setPending(false);
    if (!res.ok) return setError(res.error);
    const d = res.data!;
    toast.success(d.status === "approved" ? `تم اعتماد الطلب ${d.docNo} تلقائياً وأُرسل للمستودع.` : `أُرسل الطلب ${d.docNo} للاعتماد (${COLOR_UI[d.color].label}).`);
    setRows([blank()]);
    setTarget("");
    router.push(`/requests/${d.id}`);
  }

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label className="text-base">الشقة أو الطابق</Label>
          <select className={selectClass} value={target} onChange={(e) => setTarget(e.target.value)} aria-label="الشقة أو الطابق">
            <option value="">اختر…</option>
            {targets.map((x) => (
              <option key={`${x.scope}|${x.id}`} value={`${x.scope}|${x.id}`}>{x.label}</option>
            ))}
          </select>
        </div>
        {rows.map((r, idx) => {
          const l = preview?.lines.find((x) => x.itemId === r.itemId);
          const item = items.find((i) => i.id === r.itemId);
          const color = l && Number(r.qty) > 0 ? l.color : "none";
          const last = idx === rows.length - 1;
          return (
            <div key={r.key} className="contents" data-color={color}>
              <div className="space-y-1.5">
                <Label className="text-base">المادة</Label>
                <select className={selectClass} value={r.itemId} onChange={(e) => patch(r.key, { itemId: e.target.value })} aria-label="المادة">
                  <option value="">اختر المادة…</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-base">الكمية</Label>
                <div className="flex gap-2">
                  <Input type="number" inputMode="decimal" min={0} step="any" aria-label={`الكمية${item ? ` (${item.unit})` : ""}`} placeholder={item ? item.unit : "الكمية"} value={r.qty} onChange={(e) => patch(r.key, { qty: e.target.value })} />
                  {rows.length > 1 && (
                    <Button type="button" variant="outline" size="icon" aria-label="حذف السطر" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                      <Trash2 className="size-5" />
                    </Button>
                  )}
                </div>
                {l?.expected != null && <p className="text-sm text-muted-foreground">الحد المتوقع للشقة: {formatNumber(l.expected)} {item?.unit}</p>}
              </div>
              <div className="space-y-1.5">
                <Label className="text-base">مؤشر الطلب</Label>
                <p className={cn("flex min-h-12 items-center gap-2 rounded-lg border px-3 font-medium md:min-h-10", PILL[color].cls)} aria-live="polite">
                  {color === "green" ? <CheckCircle2 className="size-5" /> : color === "none" ? null : <TriangleAlert className="size-5" />}
                  {PILL[color].text}
                </p>
                {color === "red" && l && (
                  <p className="flex items-start gap-1.5 text-sm font-medium text-danger">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                    تنبيه أحمر: إذا تم طلب {formatNumber(Number(r.qty))} {item?.unit} - يتجاوز الحد المسموح [{formatNumber(l.expected ?? 0)}]
                  </p>
                )}
                {last && null}
              </div>
            </div>
          );
        })}
      </div>
      <Button type="button" variant="outline" onClick={() => setRows((rs) => [...rs, blank()])}>
        <Plus className="size-5" />
        مادة أخرى
      </Button>
      {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
      <FlowFooter hint="يصل الطلب للمدير والأدمن. الأخضر يُعتمد تلقائياً، والأصفر والأحمر يحتاجان اعتماداً.">
        <Button type="submit" variant="default" disabled={pending} className="bg-[#1f7a8c] hover:bg-[#1f7a8c]/90">
          <Send className="size-5" />
          {pending ? "جارٍ الإرسال…" : "تقديم طلب المواد (إرسال للمدير والأدمن)"}
        </Button>
      </FlowFooter>
    </form>
  );
}
