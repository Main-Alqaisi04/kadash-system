import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { TransferHistory } from "@/components/custody/transfer-history";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { getRecentTransfers } from "@/lib/data/transfers";

export const metadata: Metadata = { title: "استلام فائض" };

async function Lists() {
  const [waiting, done] = await Promise.all([getRecentTransfers(["return"], ["pending"], 20), getRecentTransfers(["return"], ["confirmed", "partial", "rejected"], 10)]);
  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-1 text-lg font-bold">بانتظار استلامك</h2>
        <p className="mb-3 text-sm text-muted-foreground">أكّد كل إرجاع من «مهامي» بعد أن تفحص المواد: كاملاً أو جزئياً أو رفض.</p>
        <TransferHistory rows={waiting} empty="لا توجد مرتجعات معلقة." />
      </section>
      <section>
        <h2 className="mb-3 text-lg font-bold">آخر المرتجعات</h2>
        <TransferHistory rows={done} empty="لا توجد مرتجعات بعد." />
      </section>
    </div>
  );
}

export default async function ReturnsPage() {
  await requireScreen("warehouse.returns");
  return (
    <>
      <PageHeader title="استلام فائض" description="المواد التي يعيدها الموظفون والسائقون إلى المستودع." />
      <div className="mx-auto max-w-2xl space-y-3">
        <LiveRefresh tables={["transfers"]} />
        <Suspense fallback={<CardListSkeleton count={2} />}>
          <Lists />
        </Suspense>
      </div>
    </>
  );
}
