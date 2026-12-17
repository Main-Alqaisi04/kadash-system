import { ExportMenu } from "@/components/common/export-menu";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { TransferHistory } from "@/components/custody/transfer-history";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireUser } from "@/lib/auth";
import { getRecentTransfers } from "@/lib/data/transfers";

export const metadata: Metadata = { title: "الشحنات بالطريق" };

async function List({ today }: { today: boolean }) {
  if (today) {
    const rows = (await getRecentTransfers(["issue", "handover", "return"], ["pending", "confirmed", "partial", "rejected"], 100)).filter((r) => r.at && new Date(r.at).toDateString() === new Date().toDateString());
    return <TransferHistory rows={rows} empty="لا حركة اليوم بعد." />;
  }
  return <TransferHistory rows={await getRecentTransfers(["issue", "handover", "return"], ["pending"], 50)} empty="لا توجد شحنات بالطريق." />;
}

/** V3: everything still in transit (first 50), newest first. Each row opens the receipt page. */
export default async function TransfersPage({ searchParams }: PageProps<"/transfers">) {
  await requireUser();
  const today = (await searchParams).today === "1";
  return (
    <>
      <PageHeader title={today ? "حركة اليوم" : "الشحنات بالطريق"} description={today ? "كل التسليمات والإرجاعات اليوم." : "تسليمات لم يؤكد مستلمها بعد."} actions={<ExportMenu section="transfers" />} />
      <div className="mx-auto max-w-2xl space-y-3">
        <LiveRefresh tables={["transfers"]} />
        <Suspense fallback={<CardListSkeleton count={3} />}>
          <List today={today} />
        </Suspense>
      </div>
    </>
  );
}
