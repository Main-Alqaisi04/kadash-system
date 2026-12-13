import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { getHolders } from "@/lib/data/stock";
import { getHolderStocks, getReceivers } from "@/lib/data/transfers";
import { createClient } from "@/lib/supabase/server";
import { MoveForms } from "./move-forms";

export const metadata: Metadata = { title: "نقل العهدة" };

/** Admin (and custody.edit): move custody between holders and post correction movements, always with a reason. */
export default async function MovePage() {
  const user = await requireScreen("custody.move");
  const supabase = await createClient();
  const [holders, receivers, { data: items }] = await Promise.all([
    getHolders(),
    getReceivers(),
    supabase.from("items").select("id, name, units(name)").eq("active", true).order("name"),
  ]);
  const list = [...holders.values()];
  const stocks = await getHolderStocks(list);
  type It = { id: string; name: string; units: { name: string } | null };
  return (
    <>
      <PageHeader title="نقل العهدة" description="نقل مواد من عهدة إلى أخرى بسبب مكتوب، أو تصحيح رصيد بحركة جديدة. الحركات المؤكدة لا تُعدَّل." />
      <MoveForms
        stocks={stocks}
        receivers={receivers}
        holders={list.map((h) => ({ id: h.id, label: `${h.name}${h.projectName ? ` · ${h.projectName}` : ""} (${h.roleName || "—"})` }))}
        items={((items ?? []) as unknown as It[]).map((i) => ({ id: i.id, name: i.name, unit: i.units?.name ?? "" }))}
        canCorrect={user.isAdmin}
      />
    </>
  );
}
