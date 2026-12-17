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
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getPeopleWithCustody } from "@/lib/data/picker";
import { TakeBackFlow } from "@/components/custody/take-back-flow";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "استلام بضاعة" };

async function Form({ warehouseId }: { warehouseId: string | null }) {
  const supabase = await createClient();
  const [{ data: parties }, { data: items }] = await Promise.all([
    supabase.from("external_parties").select("id, name").eq("kind", "supplier").eq("active", true).order("name"),
    supabase.from("items").select("id, name, item_class, units(name, allow_decimal), item_groups(name)").eq("active", true).order("name"),
  ]);
  type It = { id: string; name: string; item_class: "consumable" | "tool"; units: { name: string; allow_decimal: boolean } | null; item_groups: { name: string } | null };
  const options = ((items ?? []) as unknown as It[]).map((i) => ({ itemId: i.id, name: i.name, unit: i.units?.name ?? "", decimal: !!i.units?.allow_decimal, group: i.item_groups?.name, itemClass: i.item_class }));
  return <ReceiveForm warehouses={warehouseId ? [{ id: warehouseId, name: "" }] : []} suppliers={parties ?? []} options={options} />;
}

async function FromPerson({ warehouseId }: { warehouseId: string }) {
  const supabase = await createClient();
  const [people, { data: items }] = await Promise.all([
    getPeopleWithCustody(),
    supabase.from("items").select("id, name, item_class, units(name, allow_decimal), item_groups(name)").eq("active", true).order("name"),
  ]);
  type It = { id: string; name: string; item_class: "consumable" | "tool"; units: { name: string; allow_decimal: boolean } | null; item_groups: { name: string } | null };
  const options = ((items ?? []) as unknown as It[]).map((i) => ({ itemId: i.id, name: i.name, unit: i.units?.name ?? "", decimal: !!i.units?.allow_decimal, group: i.item_groups?.name, itemClass: i.item_class }));
  return <TakeBackFlow warehouseId={warehouseId} people={people} options={options} />;
}

const FROM = [
  ["supplier", "من مورّد"],
  ["person", "من موظف"],
  ["warehouse", "من مستودع آخر"],
] as const;

async function History() {
  return <TransferHistory rows={await getRecentTransfers(["receive_in"], ["confirmed"], 10)} empty="لا توجد استلامات بعد." />;
}

export default async function ReceivePage({ searchParams }: PageProps<"/warehouse/receive">) {
  await requireScreen("warehouse.receive");
  const sp = await searchParams;
  const { all, current } = await resolveWarehouse(sp.w);
  const from = FROM.some(([k]) => k === sp.from) ? (sp.from as (typeof FROM)[number][0]) : "supplier";
  const wq = typeof sp.w === "string" ? `&w=${sp.w}` : "";
  return (
    <>
      <PageHeader title="استلام بضاعة" description="سجّل ما وصل فعلاً إلى المستودع. تُضاف الكمية لرصيد المستودع فوراً." />
      <div className="mx-auto max-w-2xl space-y-6">
        {current && <WarehouseSwitch all={all} currentId={current.id} />}
        <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="مصدر البضاعة">
          {FROM.map(([k, label]) => (
            <Link key={k} href={`/warehouse/receive?from=${k}${wq}`} role="tab" aria-selected={from === k} className={cn(buttonVariants({ variant: from === k ? "default" : "outline" }), "px-2 text-[15px]")}>
              {label}
            </Link>
          ))}
        </div>
        {from === "supplier" && (
          <Suspense fallback={<CardListSkeleton count={1} />}>
            <Form warehouseId={current?.id ?? null} />
          </Suspense>
        )}
        {from === "person" && current && (
          <Suspense fallback={<CardListSkeleton count={1} />}>
            <FromPerson warehouseId={current.id} />
          </Suspense>
        )}
        {from === "warehouse" && (
          <p className="rounded-xl border bg-card p-4 text-base leading-relaxed">
            المستودع الآخر يسلّمك من شاشة «تسليم بضاعة» (يختار هذا المستودع مستلماً)، فتصلك مهمة استلام في «شاشتي» وتضغط «استلمت الكل».
          </p>
        )}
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
