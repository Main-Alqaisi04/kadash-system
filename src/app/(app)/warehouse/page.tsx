import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, Boxes, Bug, Clock, Undo2, Warehouse } from "lucide-react";
import { ActionTile, SectionCard } from "@/components/common/kit";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { SendInline } from "@/components/custody/send-form";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { formatNumber } from "@/lib/format";
import { getHolders, getStock } from "@/lib/data/stock";
import { resolveWarehouse } from "@/lib/data/warehouses";
import { WarehouseSwitch } from "@/components/custody/warehouse-switch";
import { getHolderStocks, getReceivers, getRecentTransfers } from "@/lib/data/transfers";

export const metadata: Metadata = { title: "لوحة أمين المستودع" };

async function DeliveryCard({ holderId }: { holderId: string | null }) {
  const [holders, receivers] = await Promise.all([getHolders(), getReceivers()]);
  const stocks = await getHolderStocks([...holders.values()].filter((h) => h.kind === "warehouse" && h.id === holderId));
  const wh = stocks[0];
  if (!wh) return <EmptyState icon={Warehouse} title="لا توجد بضاعة في المستودع" description="استلم بضاعة أولاً من «استلام بضاعة»." />;
  return (
    <SectionCard title="نموذج تسليم بضاعة ومواد" icon={ArrowUpFromLine} tone="success">
      <SendInline mode="issue" fromHolder={wh.id} options={wh.options} receivers={receivers} />
    </SectionCard>
  );
}

async function CurrentStock({ holderId }: { holderId: string | null }) {
  const holders = await getHolders();
  const ids = [...holders.values()].filter((h) => h.kind === "warehouse" && h.id === holderId).map((h) => h.id);
  const rows = ids.length ? await getStock({ holderIds: ids }) : [];
  const byItem = new Map<string, { name: string; unit: string; qty: number }>();
  for (const r of rows) {
    const e = byItem.get(r.itemId) ?? { name: r.itemName, unit: r.unitName, qty: 0 };
    e.qty += r.qty;
    byItem.set(r.itemId, e);
  }
  const top = [...byItem.values()].sort((a, b) => b.qty - a.qty).slice(0, 6);
  return (
    <SectionCard title="العهدة الحالية بالمستودع" icon={Boxes} action={<Link href={`/warehouse/stock${holderId ? "" : ""}`} className="text-sm font-medium text-primary underline">كل الأرصدة</Link>}>
      {top.length ? (
        <ul className="divide-y">
          {top.map((t) => (
            <li key={t.name} className="flex justify-between gap-3 py-2">
              <span className="truncate">{t.name}</span>
              <span className="shrink-0 font-bold">
                {formatNumber(t.qty)} <span className="font-normal text-muted-foreground">{t.unit}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">لا يوجد رصيد في المستودع.</p>
      )}
    </SectionCard>
  );
}

async function PendingMoves() {
  const rows = await getRecentTransfers(["issue", "handover", "return"], ["pending"], 8);
  return (
    <SectionCard title="آخر الحركات المعلقة" icon={Clock} tone="warning" count={rows.length || undefined}>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg border bg-background p-3">
              <p className="font-bold">بانتظار تأكيد {r.to ?? "المستلم"}</p>
              <p className="mt-1 flex items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>
                  {formatNumber(r.lines.length)} أصناف ({r.docNo})
                </span>
                <StatusBadge tone="warning">معلق</StatusBadge>
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">لا توجد حركات معلقة ✓</p>
      )}
    </SectionCard>
  );
}

export default async function WarehouseHome({ searchParams }: PageProps<"/warehouse">) {
  const user = await requireScreen("warehouse.board", "warehouse.receive", "warehouse.issue", "warehouse.returns", "warehouse.stock");
  const can = (k: string) => user.isAdmin || user.access.has(k);
  if (!can("warehouse.issue")) {
    const first = ["receive", "returns", "stock"].find((k) => can(`warehouse.${k}`));
    redirect(`/warehouse/${first ?? "stock"}`);
  }
  const { all, current } = await resolveWarehouse((await searchParams).w);
  return (
    <>
      <PageHeader title="لوحة أمين المستودع وموظف العدة" description="استلام وتسليم وبلاغات المستودع من مكان واحد." />
      {current && <WarehouseSwitch all={all} currentId={current.id} />}
      <div className="mb-3">
        <LiveRefresh tables={["transfers", "material_requests"]} />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {can("warehouse.receive") && <ActionTile href="/warehouse/receive" icon={ArrowDownToLine} label="استلام بضاعة جديدة" color="blue" />}
        <ActionTile href="/warehouse/issue" icon={ArrowUpFromLine} label="تسليم بضاعة لسائق / موظف" color="green" />
        {can("reports.new") && <ActionTile href="/report" icon={Bug} label="إبلاغ عن تلف أو فقدان عدة" color="red" />}
        {can("warehouse.returns") && <ActionTile href="/warehouse/returns" icon={Undo2} label="استلام فائض مرتجع" color="orange" />}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="order-2 space-y-4 lg:order-1">
          <Suspense fallback={<CardListSkeleton count={1} />}>
            <DeliveryCard holderId={current?.holderId ?? null} />
          </Suspense>
        </div>
        <div className="order-1 space-y-4 lg:order-2">
          <Suspense fallback={<CardListSkeleton count={1} />}>
            <CurrentStock holderId={current?.holderId ?? null} />
          </Suspense>
          <Suspense fallback={<CardListSkeleton count={1} />}>
            <PendingMoves />
          </Suspense>
        </div>
      </div>
    </>
  );
}
