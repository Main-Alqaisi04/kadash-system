import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { CustodyActions } from "@/components/custody/custody-actions";
import { CustodyByProject } from "@/components/custody/custody-by-project";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { holdersOfUser } from "@/lib/data/stock";
import { getHolderStocks, getReceivers } from "@/lib/data/transfers";

export const metadata: Metadata = { title: "عهدتي" };

async function Actions({ userId }: { userId: string }) {
  const [holders, receivers] = await Promise.all([holdersOfUser(userId), getReceivers()]);
  const stocks = await getHolderStocks(holders);
  if (!stocks.length) return null;
  return (
    <div className="mb-4 rounded-lg border bg-card p-3">
      <CustodyActions holders={stocks} receivers={receivers} />
    </div>
  );
}

export default async function CustodyPage() {
  const user = await requireScreen("custody.mine");
  return (
    <>
      <PageHeader title="عهدتي" description="كل ما هو مسجل على اسمك، محسوب من حركات التسليم المؤكدة. سلّم أو أرجع الفائض أو سجّل الاستهلاك من الأزرار." />
      <div className="mb-3">
        <LiveRefresh tables={["transfers"]} />
      </div>
      <Suspense fallback={null}>
        <Actions userId={user.id} />
      </Suspense>
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <CustodyByProject userId={user.id} self />
      </Suspense>
    </>
  );
}
