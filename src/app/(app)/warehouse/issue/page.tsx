import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { DeliveryFlow } from "@/components/custody/delivery-flow";
import { getIssueCatalog, getLastOperation, getPickerExtras } from "@/lib/data/picker";
import { TransferHistory } from "@/components/custody/transfer-history";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { getHolders } from "@/lib/data/stock";
import { resolveWarehouse } from "@/lib/data/warehouses";
import { WarehouseSwitch } from "@/components/custody/warehouse-switch";
import { getReceivers, getRecentTransfers } from "@/lib/data/transfers";
import { ColorBadge } from "@/components/requests/color-badge";
import { listApprovedRequests } from "@/lib/data/waste";
import Link from "next/link";
import { Warehouse } from "lucide-react";

export const metadata: Metadata = { title: "تسليم بضاعة" };

async function Form({ holderId }: { holderId: string | null }) {
  const [holders, receivers] = await Promise.all([getHolders(), getReceivers()]);
  const wh = [...holders.values()].find((h) => h.kind === "warehouse" && h.id === holderId);
  if (!wh) return <EmptyState icon={Warehouse} title="لا يوجد مستودع" description="أضف مستودعاً من الإعدادات." />;
  const [options, extras, last] = await Promise.all([getIssueCatalog(wh.id), getPickerExtras(), getLastOperation()]);
  return <DeliveryFlow fromHolder={wh.id} options={options} receivers={receivers} recent={extras.recent} kits={extras.kits} last={last} />;
}

async function Approved() {
  const rows = await listApprovedRequests();
  if (!rows.length) return null;
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">طلبات معتمدة بانتظار التسليم</h2>
      <div className="space-y-2">
        {rows.map((r) => (
          <Link key={r.id} href={`/requests/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-4 hover:bg-muted/40">
            <div>
              <p className="font-bold">
                {r.docNo} · {r.label}
              </p>
              <p className="text-sm text-muted-foreground">{r.lines.map((l) => l.itemName).join("، ")}</p>
            </div>
            <ColorBadge color={r.color} />
          </Link>
        ))}
      </div>
    </section>
  );
}

async function History() {
  return <TransferHistory rows={await getRecentTransfers(["issue", "handover"], ["pending", "confirmed", "partial", "rejected"], 12)} empty="لا توجد تسليمات بعد." />;
}

export default async function IssuePage({ searchParams }: PageProps<"/warehouse/issue">) {
  await requireScreen("warehouse.issue");
  const { all, current } = await resolveWarehouse((await searchParams).w);
  return (
    <>
      <PageHeader title="تسليم بضاعة" description="اختر المواد والكميات، ثم المستلم. يبقى التسليم معلقاً حتى يؤكد المستلم." />
      <div className="mx-auto max-w-2xl space-y-6">
        {current && <WarehouseSwitch all={all} currentId={current.id} />}
        <LiveRefresh tables={["transfers", "material_requests"]} />
        <Suspense fallback={null}>
          <Approved />
        </Suspense>
        <Suspense fallback={<CardListSkeleton count={1} />}>
          <Form holderId={current?.holderId ?? null} />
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
