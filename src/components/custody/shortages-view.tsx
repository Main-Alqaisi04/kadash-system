"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckCheck, Download, PackageMinus } from "lucide-react";
import { PersonPicker, type PersonOption } from "@/components/common/person-picker";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { closeShortageAction } from "@/app/(app)/custody/actions";
import type { ShortageRow } from "@/lib/data/shortages";
import { downloadXlsx } from "@/lib/excel";
import { formatDateTime, formatNumber } from "@/lib/format";
import { SHORTAGE_STATE_UI, shortageState } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

/** V3 R1-F: every short line with sender, receiver, item and quantity; the admin closes it with one of two big buttons. */
export function ShortagesView({ rows, canClose, people }: { rows: ShortageRow[]; canClose: boolean; people: PersonOption[] }) {
  const [tab, setTab] = useState<"open" | "closed">("open");
  const [loss, setLoss] = useState<ShortageRow | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pending, run] = useAction();
  const shown = useMemo(() => rows.filter((r) => (tab === "open") === (r.status !== "closed")), [rows, tab]);
  const open = rows.filter((r) => r.status !== "closed").length;

  const exportXlsx = () =>
    downloadXlsx(`المواد-الناقصة-${new Date().toISOString().slice(0, 10)}.xlsx`, [
      { name: "المواد الناقصة", rows: [["الرقم", "المادة", "الكمية", "الوحدة", "المُسلِّم", "المستلم", "الحالة", "على من", "التاريخ"], ...rows.map((r) => [r.docNo, r.itemName, r.qty, r.unit, r.sender, r.receiver, SHORTAGE_STATE_UI[shortageState(r.status, r.resolution)].label, r.lossUser ?? "", formatDateTime(r.createdAt)])] },
    ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["open", "closed"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={cn("h-12 rounded-full border-2 px-5 font-bold", tab === k ? "border-primary bg-primary-soft text-primary" : "bg-card")}>
            {k === "open" ? `مفتوحة (${formatNumber(open)})` : "مغلقة"}
          </button>
        ))}
        {canClose && rows.length > 0 && (
          <Button variant="outline" className="ms-auto" onClick={exportXlsx}>
            <Download />
            Excel
          </Button>
        )}
      </div>
      {!shown.length ? (
        <EmptyState icon={PackageMinus} title={tab === "open" ? "لا توجد مواد ناقصة" : "لا توجد حالات مغلقة"} />
      ) : (
        <ul className="space-y-3">
          {shown.map((r) => {
            const st = SHORTAGE_STATE_UI[shortageState(r.status, r.resolution)];
            return (
              <li key={r.id} className="rounded-xl border bg-card p-4" data-shortage={r.docNo}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-lg font-bold">{r.itemName}</p>
                    <p className="text-xl font-bold tabular-nums text-danger">{formatNumber(r.qty)} {r.unit}</p>
                  </div>
                  <StatusBadge tone={st.tone} icon={st.icon} size="lg">{st.label}</StatusBadge>
                </div>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">المُسلِّم</dt><dd className="font-medium">{r.sender}</dd>
                  <dt className="text-muted-foreground">المستلم</dt><dd className="font-medium">{r.receiver}</dd>
                  <dt className="text-muted-foreground">الشحنة</dt><dd><Link className="text-primary underline" href={`/transfers/${r.transferId}`}>{r.transferDoc}</Link></dd>
                  <dt className="text-muted-foreground">التاريخ</dt><dd>{formatDateTime(r.createdAt)}</dd>
                  {r.lossUser && (<><dt className="text-muted-foreground">الفقدان على</dt><dd className="font-bold text-danger">{r.lossUser}</dd></>)}
                </dl>
                {canClose && r.status !== "closed" && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button variant="success" size="block" disabled={pending} onClick={() => run(() => closeShortageAction(r.id, "found", null, ""), "سُجّل أنها انوجدت وسُلّمت ✓")}>
                      <CheckCheck />
                      انوجدت
                    </Button>
                    <Button variant="danger" size="block" disabled={pending} onClick={() => { setLoss(r); setWho(r.senderUser); setNote(""); }}>
                      <PackageMinus />
                      فقدان على…
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Dialog open={!!loss} onOpenChange={(o) => !o && setLoss(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>فقدان على من؟</DialogTitle>
            <DialogDescription>{loss ? `${loss.itemName} · ${formatNumber(loss.qty)} ${loss.unit}. الافتراضي هو المُسلِّم.` : ""}</DialogDescription>
          </DialogHeader>
          <PersonPicker people={people} value={who} onChange={setWho} label="اختر الشخص" />
          <Textarea rows={2} aria-label="ملاحظة" placeholder="ملاحظة (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button variant="danger" size="block" disabled={pending || !who} onClick={() => loss && run(() => closeShortageAction(loss.id, "loss", who, note), "سُجّل الفقدان ✓", () => setLoss(null))}>
            تأكيد الفقدان
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
