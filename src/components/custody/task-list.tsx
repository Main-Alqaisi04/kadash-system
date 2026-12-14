"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCheck, CheckSquare2, ClipboardCheck, Clock, ImageIcon, Printer, TriangleAlert, XCircle } from "lucide-react";
import { FlowFooter, RouteLine } from "@/components/common/kit";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/states";
import { StatusBadge, stripeClass, type StatusTone } from "@/components/common/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cancelTransferAction, completeTaskAction, finishOperationAction } from "@/app/(app)/custody/actions";
import { decideRequestAction } from "@/app/(app)/requests/actions";
import type { HolderStock, Receiver, TaskLine, TaskRow, TaskSla } from "@/lib/data/transfers";
import { formatNumber, formatRelative } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { CustodyActions } from "./custody-actions";
import { CloseApprovalButtons } from "@/components/team/close-approval-buttons";
import { RespondSheet, respondFull } from "./respond-sheet";

const SLA_UI: Record<TaskSla, { tone: StatusTone; label: string }> = {
  late: { tone: "danger", label: "متأخر" },
  pending: { tone: "warning", label: "معلق" },
  new: { tone: "info", label: "جديد" },
};

function Lines({ lines, showReceived }: { lines: TaskLine[]; showReceived?: boolean }) {
  return (
    <ul className="mt-3 divide-y rounded-md border text-base">
      {lines.map((l) => (
        <li key={l.id} className="flex items-center justify-between gap-3 px-3 py-2">
          <span className="min-w-0 flex-1 truncate">{l.itemName}</span>
          <span className="shrink-0 font-bold">
            {showReceived && l.qtyReceived != null && l.qtyReceived !== l.qty ? (
              <>
                <span className="text-danger">{formatNumber(l.qtyReceived)}</span> من {formatNumber(l.qty)}
              </>
            ) : (
              formatNumber(l.qty)
            )}{" "}
            <span className="font-normal text-muted-foreground">{l.unitName}</span>
          </span>
          <span className="shrink-0 text-sm text-muted-foreground">{CONDITION_UI[l.condition].label}</span>
        </li>
      ))}
    </ul>
  );
}

/** "قائمة المواد للتأكيد والتسليم": a checked row per line, condition in green (سليم) or red (تالف). */
function Checklist({ lines }: { lines: TaskLine[] }) {
  return (
    <section className="mt-3 rounded-lg border bg-background p-3">
      <h4 className="mb-2 flex items-center gap-2 font-bold">
        <ClipboardCheck className="size-5 text-primary" />
        قائمة المواد للتأكيد والتسليم
      </h4>
      <ul className="space-y-2">
        {lines.map((l) => (
          <li key={l.id} className="flex items-start gap-2 text-base">
            <CheckSquare2 className="mt-0.5 size-5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              {l.itemName} - <b>{formatNumber(l.qty)}</b> {l.unitName} -{" "}
              <span className={l.condition === "damaged" || l.condition === "lost" ? "font-medium text-danger" : "font-medium text-success"}>{l.condition === "damaged" ? "تالف" : l.condition === "lost" ? "مفقود" : "سليم"}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RouteCard({ from, to, at }: { from: string | null; to: string | null; at: string | null }) {
  return (
    <div className="mt-3 rounded-lg border bg-background p-3">
      <RouteLine from={from ?? "—"} to={to ?? "—"} />
      {at && (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground" suppressHydrationWarning>
          <Clock className="size-4" />
          {formatRelative(at)}
        </p>
      )}
    </div>
  );
}

function Shell({ task, children }: { task: TaskRow; children: React.ReactNode }) {
  const ui = SLA_UI[task.sla];
  return (
    <article className={cn("rounded-lg border border-s-4 bg-card p-4 shadow-card", stripeClass[ui.tone])} data-task-type={task.type}>
      <div className="flex items-center justify-between gap-2">
        <StatusBadge tone={ui.tone}>{ui.label}</StatusBadge>
        <span className="text-sm text-muted-foreground" suppressHydrationWarning>
          {formatRelative(task.createdAt)}
        </span>
      </div>
      <h3 className="mt-3 text-lg font-bold">{task.title}</h3>
      {task.details && <p className="mt-1 text-sm text-muted-foreground">{task.details}</p>}
      {children}
    </article>
  );
}

export function TaskList({ tasks, holders, receivers }: { tasks: TaskRow[]; holders: HolderStock[]; receivers: Receiver[] }) {
  const [sheet, setSheet] = useState<{ task: TaskRow; decision: "partial" | "reject" } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "finish" | "cancel"; task: TaskRow } | null>(null);
  const [pending, run] = useAction();

  if (!tasks.length) {
    return <EmptyState icon={ClipboardCheck} title="لا توجد مهام الآن" description="تظهر هنا مهام التسليم والاستلام وإنهاء العمليات عند وصولها." />;
  }

  return (
    <>
      <div className="space-y-3">
        {tasks.map((t) => {
          if (t.type === "receive" && t.transfer) {
            const tr = t.transfer;
            return (
              <Shell key={t.id} task={t}>
                <RouteCard from={tr.from} to={tr.to} at={tr.sentAt} />
                <Checklist lines={tr.lines} />
                {tr.notes && <p className="mt-2 text-sm text-muted-foreground">ملاحظة: {tr.notes}</p>}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button
                    variant="success"
                    className="h-14 text-base"
                    disabled={busy === t.id}
                    onClick={async () => {
                      setBusy(t.id);
                      await respondFull(tr.id, tr.docNo);
                      setBusy(null);
                    }}
                  >
                    <CheckCheck className="size-5" />
                    سليم
                  </Button>
                  <Button variant="outline" className="h-14 text-base" onClick={() => setSheet({ task: t, decision: "partial" })}>
                    <TriangleAlert className="size-5 text-warning" />
                    فيه ملاحظة / نقص
                  </Button>
                </div>
                <FlowFooter hint="سليم = استلمت كل المواد كما هي. أي نقص أو تلف اضغط «فيه ملاحظة».">
                  <Button variant="danger" onClick={() => setSheet({ task: t, decision: "reject" })}>
                    <XCircle className="size-5" />
                    رفضت الاستلام
                  </Button>
                </FlowFooter>
              </Shell>
            );
          }
          if (t.type === "deliver" && t.transfer) {
            return (
              <Shell key={t.id} task={t}>
                <RouteCard from={t.transfer.from} to={t.transfer.to} at={t.transfer.sentAt} />
                <Checklist lines={t.transfer.lines} />
                <p className="mt-2 text-sm text-muted-foreground">لن تُغلق المهمة من حسابك حتى يضغط المستلم «استلمت».</p>
                <div className="mt-3">
                  <Button variant="secondary" onClick={() => setConfirm({ kind: "cancel", task: t })}>
                    إلغاء التسليم
                  </Button>
                </div>
              </Shell>
            );
          }
          if (t.type === "return" && t.chainId) {
            return (
              <Shell key={t.id} task={t}>
                {holders.length > 0 ? (
                  <div className="mt-4">
                    <CustodyActions holders={holders} receivers={receivers} chain={t.chainId} compact />
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">لا توجد مواد على عهدتك حالياً.</p>
                )}
                <div className="mt-3">
                  <Button variant="success" className="w-full sm:w-auto" onClick={() => setConfirm({ kind: "finish", task: t })}>
                    <CheckCheck className="size-5" />
                    إنهاء العملية
                  </Button>
                </div>
              </Shell>
            );
          }
          if (t.type === "approval" && t.refId && t.refTable === "close_approvals") {
            return (
              <Shell key={t.id} task={t}>
                <div className="mt-4"><CloseApprovalButtons id={t.refId} /></div>
              </Shell>
            );
          }
          if (t.type === "approval" && t.refId) {
            return (
              <Shell key={t.id} task={t}>
                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  <Button variant="success" disabled={pending} onClick={() => run(() => decideRequestAction(t.refId!, true, ""), "تم اعتماد الطلب ✓")}>
                    <CheckCheck className="size-5" />
                    موافقة
                  </Button>
                  <Link href={`/requests/${t.refId}`} className={buttonVariants({ variant: "outline" })}>
                    تفاصيل الطلب
                  </Link>
                  <Link href={`/requests/${t.refId}`} className={buttonVariants({ variant: "danger" })}>
                    <XCircle className="size-5" />
                    رفض
                  </Link>
                </div>
              </Shell>
            );
          }
          if (t.type === "evaluation" && t.refId) {
            return (
              <Shell key={t.id} task={t}>
                <div className="mt-4">
                  <Link href={`/evaluations/${t.refId}`} className={buttonVariants({ variant: "success" })}>
                    فتح التقييم
                  </Link>
                </div>
              </Shell>
            );
          }
          if (t.type === "maintenance" && t.refId) {
            return (
              <Shell key={t.id} task={t}>
                <div className="mt-4">
                  <Link href="/maintenance/jobs" className={buttonVariants({ variant: "success" })}>
                    فتح مهمة الصيانة
                  </Link>
                </div>
              </Shell>
            );
          }
          if (t.type === "request" && t.refId) {
            return (
              <Shell key={t.id} task={t}>
                <div className="mt-4">
                  <Link href={`/requests/${t.refId}`} className={buttonVariants({ variant: "success" })}>
                    تسليم الطلب
                  </Link>
                </div>
              </Shell>
            );
          }
          if (t.type === "incident") {
            const photos = t.transfer?.lines.filter((l) => l.photoUrl) ?? [];
            return (
              <Shell key={t.id} task={t}>
                {t.transfer && <Lines lines={t.transfer.lines} showReceived />}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={t.refTable === "incidents" ? `/reports/${t.refId}` : "/reports"} className={buttonVariants({ variant: "default" })}>
                    فتح البلاغ
                  </Link>
                  <Button variant="outline" disabled={pending} onClick={() => run(() => completeTaskAction(t.id), "تم الاطلاع.")}>
                    <TriangleAlert className="size-5" />
                    تم الاطلاع
                  </Button>
                  {t.transfer && (
                    <a href={`/api/pdf/custody?transfer=${t.transfer.id}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline" })}>
                      <Printer className="size-5" />
                      الإيصال
                    </a>
                  )}
                  {photos[0]?.photoUrl && (
                    <a href={photos[0].photoUrl} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline" })}>
                      <ImageIcon className="size-5" />
                      الصورة
                    </a>
                  )}
                </div>
              </Shell>
            );
          }
          return <Shell key={t.id} task={t}>{null}</Shell>;
        })}
      </div>

      {sheet?.task.transfer && <RespondSheet transfer={sheet.task.transfer} decision={sheet.decision} onClose={() => setSheet(null)} />}

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        tone={confirm?.kind === "finish" ? "success" : "danger"}
        title={confirm?.kind === "finish" ? "إنهاء العملية؟" : "إلغاء التسليم؟"}
        description={
          confirm?.kind === "finish"
            ? "تأكد أنك استهلكت أو أرجعت كل الفائض. تُغلق هذه المهمة."
            : "يعود التسليم كأن لم يكن ولا تتغير الأرصدة."
        }
        confirmLabel={confirm?.kind === "finish" ? "إنهاء العملية" : "إلغاء التسليم"}
        pending={pending}
        onConfirm={() => {
          const c = confirm!;
          run(
            async () => (c.kind === "finish" ? await finishOperationAction(c.task.id) : ((await cancelTransferAction(c.task.transfer!.id)) as unknown as Awaited<ReturnType<typeof finishOperationAction>>)),
            (d) => (c.kind === "finish" ? (d?.pending ? "أُرسل الإنهاء للاعتماد ✓" : "تم إنهاء العملية ✓") : "تم إلغاء التسليم."),
            () => setConfirm(null),
          );
        }}
      />
    </>
  );
}

