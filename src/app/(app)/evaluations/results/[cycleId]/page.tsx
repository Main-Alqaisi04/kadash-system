import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { CycleTools } from "@/components/evaluations/cycle-tools";
import { buttonVariants } from "@/components/ui/button";
import { requireScreen } from "@/lib/auth";
import { listCycles, listEvaluations } from "@/lib/data/evaluations";
import { COLOR_LABEL, COLOR_TONE, EVAL_STATUS_UI, STAGE_LABEL, STAGE_ORDER, scoreText } from "@/lib/evaluations";

export const metadata: Metadata = { title: "نتائج دورة" };

async function Content({ params, canClose, canExport }: { params: PageProps<"/evaluations/results/[cycleId]">["params"]; canClose: boolean; canExport: boolean }) {
  const { cycleId } = await params;
  const [cycles, rows] = await Promise.all([listCycles(), listEvaluations({ cycleId })]);
  const cycle = cycles.find((c) => c.id === cycleId);
  if (!cycle) notFound();
  rows.sort((a, b) => a.employeeName.localeCompare(b.employeeName, "ar"));
  const sheet: (string | number | null)[][] = [
    ["الموظف", "المقيّم", "الحالة", ...STAGE_ORDER.map((s) => STAGE_LABEL[s]), "النتيجة النهائية", "اللون"],
    ...rows.map((e) => [
      e.employeeName, e.evaluatorName ?? "", EVAL_STATUS_UI[e.status].label,
      ...STAGE_ORDER.map((k) => e.stages.find((s) => s.stage === k)?.score ?? null),
      e.finalScore, e.finalColor ? COLOR_LABEL[e.finalColor] : "",
    ]),
  ];
  return (
    <>
      <PageHeader
        title={cycle.name}
        description={`${cycle.done} من ${cycle.total} مكتمل`}
        actions={
          <>
            <CycleTools cycleId={cycle.id} fileName={`evaluation-${cycle.name}`} rows={sheet} open={cycle.status === "open"} canClose={canClose} canExport={canExport} />
            <Link href="/evaluations/results" className={buttonVariants({ variant: "outline" })}>
              كل الدورات
            </Link>
          </>
        }
      />
      <div className="space-y-3">
        {rows.map((e) => (
          <Link key={e.id} href={`/evaluations/${e.id}`} className="block rounded-lg border bg-card p-4 hover:bg-muted/40" data-person={e.employeeName}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-lg font-bold">{e.employeeName}</div>
              <div className="flex gap-2">
                {e.late && <StatusBadge tone="danger">متأخر</StatusBadge>}
                {e.status === "done" && e.finalColor ? (
                  <StatusBadge tone={COLOR_TONE[e.finalColor]}>
                    النهائية {scoreText(e.finalScore, e.scale)} · {COLOR_LABEL[e.finalColor]}
                  </StatusBadge>
                ) : (
                  <StatusBadge tone={EVAL_STATUS_UI[e.status].tone}>{EVAL_STATUS_UI[e.status].label}</StatusBadge>
                )}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
              {STAGE_ORDER.map((k) => {
                const s = e.stages.find((x) => x.stage === k);
                return (
                  <div key={k} className="rounded-md border p-2 text-center" data-stage-cell={k}>
                    <div className="text-sm text-muted-foreground">{STAGE_LABEL[k]}</div>
                    {s ? <StatusBadge tone={COLOR_TONE[s.color]} className="mt-1">{scoreText(s.score, e.scale)}</StatusBadge> : <div className="mt-1 text-muted-foreground">—</div>}
                  </div>
                );
              })}
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}

export default async function Page({ params }: PageProps<"/evaluations/results/[cycleId]">) {
  const user = await requireScreen("evaluations.results");
  return (
    <>
      <LiveRefresh tables={["evaluations"]} />
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <Content params={params} canClose={user.isAdmin} canExport={user.isAdmin || user.permissions.has("evaluations.export")} />
      </Suspense>
    </>
  );
}
