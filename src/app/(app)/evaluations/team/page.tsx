import type { Metadata } from "next";
import { Suspense } from "react";
import { UsersRound } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { EvalCard } from "@/components/evaluations/eval-card";
import { requireScreen } from "@/lib/auth";
import { listEvaluations } from "@/lib/data/evaluations";

export const metadata: Metadata = { title: "تقييم الفريق" };

async function List({ userId, isAdmin }: { userId: string; isAdmin: boolean }) {
  const rows = await listEvaluations({ notEmployeeId: userId });
  if (!rows.length) return <EmptyState icon={UsersRound} title="لا توجد تقييمات لفريقك" description="تظهر هنا تقييمات موظفيك عندما تُرسل دورة تقييم." />;
  const mine = (e: (typeof rows)[number]) => (e.status === "manager_1" || e.status === "manager_2") && (e.evaluatorId === userId || isAdmin) && e.cycleStatus === "open";
  rows.sort((a, b) => Number(mine(b)) - Number(mine(a)));
  return (
    <div className="space-y-3">
      {rows.map((e) => (
        <EvalCard key={e.id} ev={e} showPerson waiting={mine(e)} />
      ))}
    </div>
  );
}

export default async function Page() {
  const user = await requireScreen("evaluations.team");
  return (
    <>
      <PageHeader title="تقييم الفريق" description="التقييمات التي بانتظارك أولاً، ثم بقية فريقك." />
      <div className="mb-3">
        <LiveRefresh tables={["evaluations"]} />
      </div>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <List userId={user.id} isAdmin={user.isAdmin} />
      </Suspense>
    </>
  );
}
