import type { Metadata } from "next";
import { Suspense } from "react";
import { Boxes } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { CorrectBalance } from "@/components/custody/correct-balance";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen, getCurrentUser } from "@/lib/auth";
import { getHolders, getStock } from "@/lib/data/stock";
import { resolveWarehouse } from "@/lib/data/warehouses";
import { WarehouseSwitch } from "@/components/custody/warehouse-switch";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI, ITEM_CLASS_UI } from "@/lib/ui-labels";

export const metadata: Metadata = { title: "الأرصدة" };

async function Body({ holderId }: { holderId: string | null }) {
  const me = await getCurrentUser();
  const canFix = !!me && (me.isAdmin || me.permissions.has("warehouse.edit"));
  const [holders, stock] = await Promise.all([getHolders(), getStock()]);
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
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full text-base">
                <thead className="bg-muted/60 text-sm text-muted-foreground">
                  <tr>
                    <th className="p-3 text-start">المادة</th>
                    <th className="p-3 text-start">النوع</th>
                    <th className="p-3 text-start">الحالة</th>
                    <th className="p-3 text-end">الكمية</th>
                    {canFix && <th className="p-3" />}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {g.rows.map((s) => (
                    <tr key={`${s.holderId}-${s.itemId}-${s.condition}`}>
                      <td className="p-3">
                        {s.itemName}
                        {(holders.get(s.holderId)?.kind === "warehouse" && stock.some((x) => x !== s && x.holderId !== s.holderId && holders.get(x.holderId)?.kind === "warehouse")) ? (
                          <span className="text-sm text-muted-foreground"> · {holders.get(s.holderId)?.name}</span>
                        ) : null}
                      </td>
                      <td className="p-3"><StatusBadge tone={ITEM_CLASS_UI[s.itemClass].tone}>{ITEM_CLASS_UI[s.itemClass].label}</StatusBadge></td>
                      <td className="p-3">{CONDITION_UI[s.condition].label}</td>
                      <td className={`p-3 text-end font-bold ${s.qty < 0 ? "text-danger" : ""}`} data-negative={s.qty < 0 || undefined}>{formatNumber(s.qty)} <span className="font-normal text-muted-foreground">{s.unitName}</span>{s.qty < 0 && <span className="block text-sm font-medium">رصيد سالب: سُلّم أكثر من المسجّل</span>}</td>
                      {canFix && (<td className="p-3 text-end"><CorrectBalance holderId={s.holderId} itemId={s.itemId} condition={s.condition} name={s.itemName} qty={s.qty} unit={s.unitName} /></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
      <PageHeader title="الأرصدة" description="ما في المستودع الآن، محسوب من الحركات المؤكدة فقط. «فاقد قيد التحقيق» هو النقص الذي يُسجَّل عند الاستلام الجزئي." />
      {current && <WarehouseSwitch all={all} currentId={current.id} />}
      <div className="mb-3">
        <LiveRefresh tables={["transfers"]} />
      </div>
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <Body holderId={current?.holderId ?? null} />
      </Suspense>
    </>
  );
}
