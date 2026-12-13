import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { SendInline } from "@/components/custody/send-form";
import { TransferHistory } from "@/components/custody/transfer-history";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { getHolders } from "@/lib/data/stock";
import { getHolderStocks, getReceivers, getRecentTransfers } from "@/lib/data/transfers";
import { Warehouse } from "lucide-react";

export const metadata: Metadata = { title: "تسليم بضاعة" };

async function Form() {
  const [holders, receivers] = await Promise.all([getHolders(), getReceivers()]);
  const stocks = await getHolderStocks([...holders.values()].filter((h) => h.kind === "warehouse"));
  const wh = stocks[0];
  if (!wh) return <EmptyState icon={Warehouse} title="لا توجد بضاعة في المستودع" description="استلم بضاعة أولاً من «استلام بضاعة»." />;
  return <SendInline mode="issue" fromHolder={wh.id} options={wh.options} receivers={receivers} />;
}

async function History() {
  return <TransferHistory rows={await getRecentTransfers(["issue", "handover"], ["pending", "confirmed", "partial", "rejected"], 12)} empty="لا توجد تسليمات بعد." />;
}

export default async function IssuePage() {
  await requireScreen("warehouse.issue");
  return (
    <>
      <PageHeader title="تسليم بضاعة" description="اختر المواد والكميات، ثم المستلم. يبقى التسليم معلقاً حتى يؤكد المستلم." />
      <div className="mx-auto max-w-2xl space-y-6">
        <LiveRefresh tables={["transfers"]} />
        <Suspense fallback={<CardListSkeleton count={1} />}>
          <Form />
        </Suspense>
        <section>
          <h2 className="mb-3 text-lg font-bold">آخر التسليمات</h2>
          <Suspense fallback={<CardListSkeleton count={2} />}>
            <History />
          </Suspense>
        </section>
      </div>
    </>
  );
}
