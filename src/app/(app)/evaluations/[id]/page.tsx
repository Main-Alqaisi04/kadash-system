import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { StageForm } from "@/components/evaluations/stage-form";
import { StageTimeline } from "@/components/evaluations/stage-timeline";
import { buttonVariants } from "@/components/ui/button";
import { requireScreen } from "@/lib/auth";
import { getEvaluation } from "@/lib/data/evaluations";
import { COLOR_LABEL, COLOR_TONE, EVAL_STATUS_UI, STAGE_LABEL, inRound, roundOf, scoreText } from "@/lib/evaluations";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "تقييم" };

async function Content({ params, userId, isAdmin }: { params: PageProps<"/evaluations/[id]">["params"]; userId: string; isAdmin: boolean }) {
  const { id } = await params;
  const data = await getEvaluation(id);
  if (!data) notFound();
  const { ev, template } = data;
  const self = ev.status === "self_1" || ev.status === "self_2";
  const manager = ev.status === "manager_1" || ev.status === "manager_2";
  const canAct = ev.cycleStatus === "open" && ((self && ev.employeeId === userId) || (manager && (ev.evaluatorId === userId || isAdmin)));
  const round = ev.status === "done" ? "1" : roundOf(ev.status);
  const criteria = template.criteria.filter((c) => inRound(c.stage, round));
  const st = EVAL_STATUS_UI[ev.status];
  return (
    <>
      <PageHeader
        title={`${ev.employeeName} · ${ev.cycleName}`}
        description={`حتى ${formatDate(ev.endsOn)} · المقيّم: ${ev.evaluatorName ?? "—"}`}
        actions={
          <Link href={manager || ev.employeeId !== userId ? "/evaluations/team" : "/evaluations"} className={buttonVariants({ variant: "outline" })}>
            رجوع
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <StatusBadge tone={ev.late ? "danger" : st.tone}>{ev.late ? "متأخر · " : ""}{st.label}</StatusBadge>
        {ev.cycleStatus === "closed" && ev.status !== "done" && <StatusBadge tone="neutral">الدورة مغلقة</StatusBadge>}
        {ev.status === "done" && ev.finalColor && (
          <StatusBadge tone={COLOR_TONE[ev.finalColor]} className="text-base">
            النتيجة النهائية {scoreText(ev.finalScore, ev.scale)} · {COLOR_LABEL[ev.finalColor]}
          </StatusBadge>
        )}
      </div>
      <div className="space-y-4">
        {canAct && ev.status !== "done" && (
          <StageForm
            key={ev.status}
            evaluationId={ev.id}
            scale={ev.scale}
            criteria={criteria}
            title={STAGE_LABEL[ev.status]}
            submitLabel={self ? "إرسال تقييمي" : "إرسال تقييم المدير"}
          />
        )}
        <StageTimeline stages={ev.stages} status={ev.status} scale={ev.scale} criteria={template.criteria} />
      </div>
    </>
  );
}

export default async function Page({ params }: PageProps<"/evaluations/[id]">) {
  const user = await requireScreen("evaluations.mine", "evaluations.team", "evaluations.results");
  return (
    <>
      <LiveRefresh tables={["evaluations"]} />
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <Content params={params} userId={user.id} isAdmin={user.isAdmin} />
      </Suspense>
    </>
  );
}
