"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, CheckCheck, Pencil, Trash2, Undo2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { respondTransferAction } from "@/app/(app)/custody/actions";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { QtyStepper } from "@/components/common/qty-stepper";
import { StatusBadge } from "@/components/common/status-badge";
import { SuccessScreen } from "@/components/common/success-screen";
import { Button } from "@/components/ui/button";
import type { TransferDetail } from "@/lib/data/transfers";
import { formatNumber } from "@/lib/format";
import { ToolCheck } from "@/components/reports/tool-check";
import { prepareImage } from "@/lib/image";
import { CONDITION_UI } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";

type Cond = "new" | "used" | "damaged";
const CONDS: { key: Cond; label: string; on: string }[] = [
  { key: "new", label: "جديد", on: "border-info bg-info text-white" },
  { key: "used", label: "مستعمل", on: "border-warning bg-warning text-black" },
  { key: "damaged", label: "تالف", on: "border-danger bg-danger text-white" },
];

type Done = { status: "confirmed" | "partial" | "rejected"; docNo: string };

/** V3 R1-A.5: the receiver opens the notification and sees the FULL list. One big button finishes it; "تعديل" opens the list. */
export function ReceiveFlow({ t }: { t: TransferDetail }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(t.lines.map((l) => [l.id, l.qty])));
  const [cond, setCond] = useState<Record<string, string>>(() => Object.fromEntries(t.lines.map((l) => [l.id, l.condition])));
  const [photo, setPhoto] = useState<File | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const short = t.lines.filter((l) => (qty[l.id] ?? l.qty) < l.qty);
  const changed = short.length > 0 || t.lines.some((l) => cond[l.id] !== l.condition);

  async function send(decision: "full" | "partial" | "reject", note?: string) {
    const form = new FormData();
    form.set("id", t.id);
    form.set("decision", decision);
    if (note) form.set("note", note);
    if (decision === "partial") form.set("lines", JSON.stringify(t.lines.map((l) => ({ line_id: l.id, qty_received: qty[l.id] ?? l.qty, condition: cond[l.id] }))));
    if (photo && decision !== "full") {
      const p = await prepareImage(photo);
      form.set("photo", p.photo);
      form.set("thumb", p.thumb);
    }
    start(async () => {
      const res = await respondTransferAction(form);
      if (!res.ok) return void toast.error(res.error);
      setDone({ status: res.data!.status, docNo: res.data!.docNo });
      router.refresh();
    });
  }

  if (done)
    return (
      <SuccessScreen
        title={done.status === "confirmed" ? "تم الاستلام" : done.status === "partial" ? "تم الاستلام ناقصاً" : "تم رفض الشحنة"}
        detail={done.status === "partial" ? "الباقي بقي على عهدة المُسلِّم وتم إبلاغ الأدمن." : done.status === "rejected" ? "بقيت المواد عند المُسلِّم." : `أُضيفت المواد إلى عهدتك (${done.docNo})`}
        actions={[
          { label: "العودة إلى شاشتي", href: "/home", primary: true },
          ...(done.status !== "rejected" ? [{ label: "عرض الإيصال", href: `/api/pdf/custody?transfer=${t.id}` }] : []),
        ]}
      />
    );

  if (!editing)
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-bold">المواد المُرسَلة ({formatNumber(t.lines.length)})</h2>
        <ul className="divide-y rounded-xl border bg-card">
          {t.lines.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 p-4">
              <span className="text-lg font-bold">{l.name}</span>
              <span className="shrink-0 text-end">
                <span className="block text-lg font-bold tabular-nums">{formatNumber(l.qty)} {l.unit}</span>
                <span className="text-sm text-muted-foreground">{CONDITION_UI[l.condition].label}</span>
              </span>
            </li>
          ))}
        </ul>
        <ToolCheck tools={t.lines.filter((l) => l.cls === "tool" || l.cls === "asset").map((l) => ({ itemId: l.itemId, name: l.name }))} />
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 space-y-2 border-t bg-background/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
          <Button size="block" variant="success" className="h-16 text-xl" disabled={pending} onClick={() => send("full")}>
            <CheckCheck className="size-6" />
            {pending ? "جارٍ التأكيد…" : "استلام الكل"}
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button size="block" variant="outline" disabled={pending} onClick={() => setEditing(true)}>
              <Pencil />
              تعديل
            </Button>
            <Button size="block" variant="outline" className="border-danger/50 text-danger" disabled={pending} onClick={() => setRejecting(true)}>
              <XCircle />
              رفض الشحنة
            </Button>
          </div>
        </div>
        <RejectDialog open={rejecting} onOpenChange={setRejecting} pending={pending} onConfirm={(note) => send("reject", note)} />
      </div>
    );

  return (
    <div className="space-y-4">
      <p className="rounded-lg bg-info/10 p-3 text-info">قلّل الكمية أو غيّر الحالة أو احذف سطراً. لا يمكنك استلام أكثر مما أُرسل.</p>
      <ul className="space-y-3">
        {t.lines.map((l) => {
          const q = qty[l.id] ?? l.qty;
          const removed = q === 0;
          return (
            <li key={l.id} className={cn("rounded-xl border bg-card p-4", removed && "border-danger/50 bg-danger/5")}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-bold">{l.name}</p>
                  <p className="text-muted-foreground">المُرسَل: {formatNumber(l.qty)} {l.unit}</p>
                </div>
                {removed ? (
                  <Button size="sm" variant="outline" onClick={() => setQty((p) => ({ ...p, [l.id]: l.qty }))}>
                    <Undo2 />
                    إرجاع السطر
                  </Button>
                ) : (
                  <Button size="icon-sm" variant="ghost" aria-label={`حذف ${l.name}`} className="text-danger" onClick={() => setQty((p) => ({ ...p, [l.id]: 0 }))}>
                    <Trash2 />
                  </Button>
                )}
              </div>
              {removed ? (
                <p className="mt-2 flex items-center gap-2 font-bold text-danger"><XCircle className="size-5" />لم يصل: سيُسجَّل ناقصاً</p>
              ) : (
                <div className="mt-3 space-y-3">
                  <QtyStepper label={`الكمية المستلمة من ${l.name}`} value={q} min={0} max={l.qty} decimal={l.decimal} onChange={(n) => setQty((p) => ({ ...p, [l.id]: n }))} />
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={`حالة ${l.name}`}>
                    {CONDS.map((c) => (
                      <button key={c.key} type="button" role="radio" aria-checked={cond[l.id] === c.key}
                        onClick={() => setCond((p) => ({ ...p, [l.id]: c.key }))}
                        className={cn("h-12 rounded-lg border-2 font-bold", cond[l.id] === c.key ? c.on : "bg-card text-muted-foreground")}>
                        {c.label}
                      </button>
                    ))}
                  </div>
                  {q < l.qty && (
                    <p className="flex items-center gap-2 font-bold text-danger"><StatusBadge tone="danger" icon={XCircle}>ناقص {formatNumber(l.qty - q)} {l.unit}</StatusBadge></p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {short.length > 0 && (
        <div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          <Button type="button" variant="outline" size="block" onClick={() => fileRef.current?.click()}>
            <Camera />
            {photo ? "تغيير الصورة" : "صورة للنقص (اختياري)"}
          </Button>
          {photo && <p className="mt-1 text-sm text-muted-foreground">{photo.name}</p>}
        </div>
      )}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 space-y-2 border-t bg-background/95 p-3 backdrop-blur md:sticky md:bottom-4 md:rounded-xl md:border md:shadow-lg">
        <p className="text-center text-lg font-bold">
          ستستلم {formatNumber(t.lines.reduce((n, l) => n + (qty[l.id] ?? l.qty), 0))} من {formatNumber(t.lines.reduce((n, l) => n + l.qty, 0))}
        </p>
        <Button size="block" variant="success" disabled={pending} onClick={() => send(changed ? (t.lines.every((l) => (qty[l.id] ?? l.qty) === 0) ? "reject" : "partial") : "full")}>
          <CheckCheck />
          {pending ? "جارٍ التأكيد…" : "تأكيد الاستلام"}
        </Button>
        <Button size="block" variant="secondary" disabled={pending} onClick={() => setEditing(false)}>
          رجوع
        </Button>
      </div>
    </div>
  );
}

function RejectDialog({ open, onOpenChange, pending, onConfirm }: { open: boolean; onOpenChange: (o: boolean) => void; pending: boolean; onConfirm: (note: string) => void }) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="رفض الشحنة كاملة؟"
      description="تبقى المواد على عهدة المُسلِّم ويُبلَّغ الأدمن."
      confirmLabel="رفض الشحنة"
      reason={{ label: "سبب الرفض" }}
      pending={pending}
      onConfirm={onConfirm}
    />
  );
}

export { CONDITION_UI };
