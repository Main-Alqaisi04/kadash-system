import type { Metadata } from "next";
import { Suspense } from "react";
import { Star } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { EvalCard } from "@/components/evaluations/eval-card";
import { requireScreen } from "@/lib/auth";
import { listEvaluations } from "@/lib/data/evaluations";

export const metadata: Metadata = { title: "تقييمي" };

async function List({ userId }: { userId: string }) {
  const rows = await listEvaluations({ employeeId: userId });
  if (!rows.length) return <EmptyState icon={Star} title="لا يوجد تقييم لك الآن" description="عندما يرسل الأدمن دورة تقييم جديدة تصلك هنا وفي مهامي." />;
  const waiting = (s: string) => s === "self_1" || s === "self_2";
  rows.sort((a, b) => Number(waiting(b.status)) - Number(waiting(a.status)));
  return (
    <div className="space-y-3">
      {rows.map((e) => (
        <EvalCard key={e.id} ev={e} waiting={waiting(e.status)} />
      ))}
    </div>
  );
}

export default async function Page() {
  const user = await requireScreen("evaluations.mine");
  return (
    <>
      <PageHeader title="تقييمي" description="تقييمك الذاتي ثم تقييم مديرك على مرحلتين. كل مرحلة تبقى محفوظة." />
      <div className="mb-3">
        <LiveRefresh tables={["evaluations"]} />
      </div>
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <List userId={user.id} />
      </Suspense>
    </>
  );
}
