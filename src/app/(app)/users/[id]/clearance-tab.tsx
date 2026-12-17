"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, CircleCheckBig, Printer, TriangleAlert } from "lucide-react";
import { UserSelect, type PickUser } from "@/components/admin/user-picker";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ExportMenu } from "@/components/common/export-menu";
import { StatusBadge } from "@/components/common/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Clearance } from "@/lib/data/clearance";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { moveAllCustodyAction, setActiveAction } from "../actions";

/** براءة ذمة: what he holds, one tap to hand it all to another person, then the account may be stopped. */
export function ClearanceTab({ userId, userName, isActive, data, people }: { userId: string; userName: string; isActive: boolean; data: Clearance; people: PickUser[] }) {
  const [to, setTo] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, run] = useAction();
  const target = people.find((p) => p.id === to);
  const clear = data.holdings.length === 0 && data.pending.length === 0;
  const byProject = new Map<string, Clearance["holdings"]>();
  for (const h of data.holdings) (byProject.get(h.project ?? "بدون مشروع") ?? byProject.set(h.project ?? "بدون مشروع", []).get(h.project ?? "بدون مشروع")!).push(h);

  return (
    <div className="space-y-4">
      <div className={clear ? "flex items-center gap-2 rounded-lg border border-success/40 bg-success/10 p-4 font-bold text-success" : "flex items-center gap-2 rounded-lg border border-warning/50 bg-warning/15 p-4 font-bold"}>
        {clear ? <CircleCheckBig className="size-6" /> : <TriangleAlert className="size-6" />}
        {clear ? "ذمته خالية: لا عهدة ولا تسليم في الطريق." : `عنده ${data.holdings.length} صنف في العهدة${data.pending.length ? ` و${data.pending.length} تسليم في الطريق` : ""}.`}
      </div>

      {(data.keeperOf.length > 0 || data.managerOf.length > 0) && (
        <div role="note" className="space-y-1 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">
          {data.keeperOf.length > 0 && <p>أمين المستودع: {data.keeperOf.join("، ")}. عيّن أميناً آخر من الإعدادات ← المستودعات.</p>}
          {data.managerOf.length > 0 && <p>مدير المشاريع: {data.managerOf.join("، ")}. غيّر مدير المشروع من صفحة المشروع.</p>}
        </div>
      )}

      {data.pending.length > 0 && (
        <section className="space-y-2 rounded-lg border bg-card p-3">
          <h3 className="font-bold">تسليمات في الطريق (يجب أن تنتهي أولاً)</h3>
          <ul className="divide-y">
            {data.pending.map((t) => (
              <li key={t.id}>
                <Link href={`/transfers/${t.id}`} className="flex min-h-12 items-center justify-between gap-2 py-2 hover:underline">
                  <span className="truncate">{t.docNo}: {t.from ?? "—"} ← {t.to ?? "—"}</span>
                  <StatusBadge tone="warning">معلّق</StatusBadge>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {[...byProject.entries()].map(([project, rows]) => (
        <section key={project} className="space-y-1 rounded-lg border bg-card p-3">
          <h3 className="font-bold">{project}</h3>
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={`${r.holderId}-${r.itemId}-${r.condition}`} className="flex min-h-11 items-center justify-between gap-2 py-1.5">
                <span className="min-w-0 flex-1 truncate">{r.item}</span>
                <StatusBadge tone={CONDITION_UI[r.condition].tone}>{CONDITION_UI[r.condition].label}</StatusBadge>
                <span className="qty w-24 shrink-0 text-end font-bold">{formatNumber(r.qty)} {r.unit}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {data.holdings.length > 0 && data.pending.length === 0 && (
        <section className="space-y-3 rounded-lg border bg-card p-4">
          <h3 className="font-bold">نقل كل العهدة إلى شخص آخر</h3>
          <UserSelect users={people} value={to} onChange={setTo} placeholder="اختر المستلم" />
          <p className="text-sm text-muted-foreground">تُنقل كل مادة بحركة مؤكدة (نقل عهدة) إلى المستلم في نفس المشروع، وتظهر في سجله وسجل الحركات.</p>
          <Button variant="success" disabled={!to || pending} onClick={() => setConfirm(true)} className="max-md:w-full">
            <ArrowLeftRight className="size-5" />
            نقل كل العهدة
          </Button>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <Link href={`/users/${userId}/clearance`} className={buttonVariants({ variant: "outline" })}>
          <Printer className="size-5" />
          ورقة براءة الذمة
        </Link>
        <ExportMenu section="clearance" extra={{ user: userId }} />
        {isActive && clear && (
          <Button variant="danger" disabled={pending} onClick={() => run(() => setActiveAction(userId, false), `تم إيقاف حساب ${userName} ✓`)}>
            إيقاف الحساب الآن
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`نقل عهدة ${userName} إلى ${target?.fullName ?? ""}؟`}
        description={`ينتقل ${data.holdings.length} صنف. لا يمكن التراجع إلا بنقل جديد.`}
        confirmLabel="نقل كل العهدة"
        pending={pending}
        onConfirm={() => to && run(() => moveAllCustodyAction(userId, to), (n) => `تم نقل العهدة (${n} حركة) ✓ ذمته خالية الآن`, () => setConfirm(false))}
      />
    </div>
  );
}
