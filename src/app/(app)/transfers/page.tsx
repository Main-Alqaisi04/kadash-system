import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { TransferHistory } from "@/components/custody/transfer-history";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireUser } from "@/lib/auth";
import { getRecentTransfers } from "@/lib/data/transfers";

export const metadata: Metadata = { title: "الشحنات بالطريق" };

async function List() {
  return <TransferHistory rows={await getRecentTransfers(["issue", "handover", "return"], ["pending"], 50)} empty="لا توجد شحنات بالطريق." />;
}

/** V3: everything still in transit (first 50), newest first. Each row opens the receipt page. */
export default async function TransfersPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="الشحنات بالطريق" description="تسليمات لم يؤكد مستلمها بعد." />
      <div className="mx-auto max-w-2xl space-y-3">
        <LiveRefresh tables={["transfers"]} />
        <Suspense fallback={<CardListSkeleton count={3} />}>
          <List />
        </Suspense>
      </div>
    </>
  );
}
