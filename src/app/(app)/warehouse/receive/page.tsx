import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { TransferHistory } from "@/components/custody/transfer-history";
import { requireScreen } from "@/lib/auth";
import { resolveWarehouse } from "@/lib/data/warehouses";
import { WarehouseSwitch } from "@/components/custody/warehouse-switch";
import { getRecentTransfers } from "@/lib/data/transfers";
import { createClient } from "@/lib/supabase/server";
import { ReceiveForm } from "./receive-form";

export const metadata: Metadata = { title: "استلام بضاعة" };

async function Form({ warehouseId }: { warehouseId: string | null }) {
  const supabase = await createClient();
  const [{ data: parties }, { data: items }] = await Promise.all([
    supabase.from("external_parties").select("id, name").eq("kind", "supplier").eq("active", true).order("name"),
    supabase.from("items").select("id, name, item_class, units(name, allow_decimal), item_groups(name)").eq("active", true).order("name"),
  ]);
  type It = { id: string; name: string; item_class: "consumable" | "asset" | "tool"; units: { name: string; allow_decimal: boolean } | null; item_groups: { name: string } | null };
  const options = ((items ?? []) as unknown as It[]).map((i) => ({ itemId: i.id, name: i.name, unit: i.units?.name ?? "", decimal: !!i.units?.allow_decimal, group: i.item_groups?.name, itemClass: i.item_class }));
  return <ReceiveForm warehouses={warehouseId ? [{ id: warehouseId, name: "" }] : []} suppliers={parties ?? []} options={options} />;
}

async function History() {
  return <TransferHistory rows={await getRecentTransfers(["receive_in"], ["confirmed"], 10)} empty="لا توجد استلامات بعد." />;
}

export default async function ReceivePage({ searchParams }: PageProps<"/warehouse/receive">) {
  await requireScreen("warehouse.receive");
  const { all, current } = await resolveWarehouse((await searchParams).w);
  return (
    <>
      <PageHeader title="استلام بضاعة" description="سجّل ما وصل فعلاً إلى المستودع. تُضاف الكمية لرصيد المستودع فوراً." />
      <div className="mx-auto max-w-2xl space-y-6">
        {current && <WarehouseSwitch all={all} currentId={current.id} />}
        <Suspense fallback={<CardListSkeleton count={1} />}>
          <Form warehouseId={current?.id ?? null} />
        </Suspense>
        <section>
          <h2 className="mb-3 text-lg font-bold">آخر الاستلامات</h2>
          <Suspense fallback={<CardListSkeleton count={2} />}>
            <History />
          </Suspense>
        </section>
      </div>
    </>
  );
}
