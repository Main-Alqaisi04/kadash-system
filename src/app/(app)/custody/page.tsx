import { ExportMenu } from "@/components/common/export-menu";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { CustodyActions } from "@/components/custody/custody-actions";
import { CustodyByProject } from "@/components/custody/custody-by-project";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { ExternalReceive } from "@/components/custody/external-receive";
import { requireScreen } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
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

async function External() {
  const supabase = await createClient();
  const [{ data: parties }, { data: items }, { data: units }] = await Promise.all([
    supabase.from("external_parties").select("id, name, kind").eq("active", true).order("name"),
    supabase.from("items").select("id, name, item_class, units(name, allow_decimal), item_groups(name)").eq("active", true).order("name"),
    supabase.from("units").select("id, name").eq("active", true).order("sort"),
  ]);
  type It = { id: string; name: string; item_class: "consumable" | "tool"; units: { name: string; allow_decimal: boolean } | null; item_groups: { name: string } | null };
  const options = ((items ?? []) as unknown as It[]).map((i) => ({ itemId: i.id, name: i.name, unit: i.units?.name ?? "", decimal: !!i.units?.allow_decimal, group: i.item_groups?.name, itemClass: i.item_class }));
  if (!(parties ?? []).length) return null;
  return (
    <div className="mb-4">
      <ExternalReceive parties={parties ?? []} options={options} units={units ?? []} />
    </div>
  );
}

export default async function CustodyPage() {
  const user = await requireScreen("custody.mine");
  return (
    <>
      <PageHeader title="عهدتي" description="كل ما هو مسجل على اسمك، محسوب من حركات التسليم المؤكدة. سلّم أو أرجع الفائض أو سجّل الاستهلاك من الأزرار." actions={<ExportMenu section="custody" />} />
      <div className="mb-3">
        <LiveRefresh tables={["transfers"]} />
      </div>
      <Suspense fallback={null}>
        <External />
      </Suspense>
      <Suspense fallback={null}>
        <Actions userId={user.id} />
      </Suspense>
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <CustodyByProject userId={user.id} self />
      </Suspense>
    </>
  );
}
