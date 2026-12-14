import type { Metadata } from "next";
import { Suspense } from "react";
import { Wrench } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { JobCard } from "@/components/maintenance/job-card";
import { requireScreen } from "@/lib/auth";
import { getMyJobs, myMaterialOptions } from "@/lib/data/maintenance";

export const metadata: Metadata = { title: "مهام الصيانة" };

async function Jobs({ userId }: { userId: string }) {
  const [jobs, options] = await Promise.all([getMyJobs(userId), myMaterialOptions(userId)]);
  if (!jobs.length) return <EmptyState icon={Wrench} title="لا توجد مهام صيانة" description="تظهر هنا التذاكر المسندة إليك حتى تنجزها." />;
  return (
    <div className="space-y-3">
      {jobs.map((j) => (
        <JobCard key={j.ticket.id} ticket={j.ticket} before={j.before} after={j.after} options={options} />
      ))}
    </div>
  );
}

export default async function Page() {
  const user = await requireScreen("maintenance.jobs");
  return (
    <>
      <PageHeader title="مهام الصيانة" description="تبقى المهمة ظاهرة حتى تضغط «تم إنجاز الصيانة» بعد صور قبل وبعد." />
      <div className="mb-3">
        <LiveRefresh tables={["maintenance_tickets", "tasks"]} />
      </div>
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <Jobs userId={user.id} />
      </Suspense>
    </>
  );
}
