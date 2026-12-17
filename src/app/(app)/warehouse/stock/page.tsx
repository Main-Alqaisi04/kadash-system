import { ExportMenu } from "@/components/common/export-menu";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Boxes } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { StockRow } from "@/components/custody/stock-row";
import { requireScreen, getCurrentUser } from "@/lib/auth";
import { getLowStock } from "@/lib/data/dashboard-v3";
import { getHolders, getStock } from "@/lib/data/stock";
import { resolveWarehouse } from "@/lib/data/warehouses";
import { WarehouseSwitch } from "@/components/custody/warehouse-switch";

export const metadata: Metadata = { title: "الأرصدة" };

async function Body({ holderId, low }: { holderId: string | null; low: boolean }) {
  const me = await getCurrentUser();
  const canFix = !!me && (me.isAdmin || me.permissions.has("warehouse.edit"));
  const [holders, allStock, lowRows] = await Promise.all([getHolders(), getStock(), low ? getLowStock() : Promise.resolve([])]);
  const lowIds = new Set(lowRows.map((r) => r.itemId));
  const stock = low ? allStock.filter((s) => lowIds.has(s.itemId)) : allStock;
  const groups = [
    { title: "المستودع", rows: stock.filter((s) => s.holderId === holderId) },
    { title: "فاقد قيد التحقيق", rows: stock.filter((s) => holders.get(s.holderId)?.kind === "loss"), danger: true },
  ];
  if (groups.every((g) => !g.rows.length)) return <EmptyState icon={Boxes} title="لا توجد أرصدة في المستودع" description="تظهر هنا الأرصدة بعد أول استلام بضاعة." />;
  return (
    <div className="space-y-6">
      {groups.map((g) =>
        g.rows.length ? (
          <section key={g.title}>
            <h2 className={`mb-2 text-lg font-bold ${g.danger ? "text-danger" : ""}`}>{g.title}</h2>
            <ul className="grid gap-2 md:grid-cols-2">
              {g.rows.map((s) => (
                <StockRow key={`${s.holderId}-${s.itemId}-${s.condition}`} holderId={s.holderId} itemId={s.itemId} name={s.itemName} condition={s.condition} qty={s.qty} unit={s.unitName} canFix={canFix}
                  where={holders.get(s.holderId)?.kind === "warehouse" && stock.some((x) => x.holderId !== s.holderId && holders.get(x.holderId)?.kind === "warehouse") ? holders.get(s.holderId)?.name : undefined} />
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </div>
  );
}

export default async function StockPage({ searchParams }: PageProps<"/warehouse/stock">) {
  await requireScreen("warehouse.stock");
  const { all, current } = await resolveWarehouse((await searchParams).w);
  return (
    <>
      <PageHeader title="الأرصدة" description="محسوبة من الحركات المؤكدة. اضغط على الكمية لتصحيحها." actions={<ExportMenu section="balances" />} />
      {current && <WarehouseSwitch all={all} currentId={current.id} />}
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <Body holderId={current?.holderId ?? null} low={(await searchParams).low === "1"} />
      </Suspense>
    </>
  );
}
