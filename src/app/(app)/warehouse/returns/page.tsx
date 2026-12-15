import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { TransferHistory } from "@/components/custody/transfer-history";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { getRecentTransfers } from "@/lib/data/transfers";
import { getPeopleWithCustody } from "@/lib/data/picker";
import { resolveWarehouse } from "@/lib/data/warehouses";
import { TakeBackFlow } from "@/components/custody/take-back-flow";
import { WarehouseSwitch } from "@/components/custody/warehouse-switch";

export const metadata: Metadata = { title: "استلام بضاعة من شخص" };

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

async function TakeBack({ warehouseId }: { warehouseId: string }) {
  const people = await getPeopleWithCustody();
  return <TakeBackFlow warehouseId={warehouseId} people={people} />;
}

export default async function ReturnsPage({ searchParams }: PageProps<"/warehouse/returns">) {
  await requireScreen("warehouse.returns");
  const { all, current } = await resolveWarehouse((await searchParams).w);
  return (
    <>
      <PageHeader title="استلام بضاعة من شخص" description="اختر الشخص، ثم ما أعاده. يُسجَّل الاستلام فوراً." />
      <div className="mx-auto max-w-2xl space-y-6">
        {current && <WarehouseSwitch all={all} currentId={current.id} />}
        {current && (
          <Suspense fallback={<CardListSkeleton count={1} />}>
            <TakeBack warehouseId={current.id} />
          </Suspense>
        )}
        <LiveRefresh tables={["transfers"]} />
        <Suspense fallback={<CardListSkeleton count={2} />}>
          <Lists />
        </Suspense>
      </div>
    </>
  );
}
