import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { getHolders, getItemIndex, getStock } from "@/lib/data/stock";
import { createClient } from "@/lib/supabase/server";
import { ToolsView, type ToolRow, type SerialTool } from "./tools-view";

export const metadata: Metadata = { title: "العدة" };

/** Durable items (tools and assets): handed over and returned, never consumed (decision 62). */
export default async function ToolsPage({ searchParams }: PageProps<"/tools">) {
  const user = await requireScreen("projects.tools");
  const sp = await searchParams;
  const supabase = await createClient();
  const [stock, holders, items, { data: serials }] = await Promise.all([
    getStock(),
    getHolders(),
    getItemIndex(),
    supabase.from("tools").select("id, serial_no, condition, notes, item_id").order("serial_no"),
  ]);

  const byItem = new Map<string, ToolRow>();
  for (const s of stock) {
    if (s.itemClass === "consumable") continue;
    const h = holders.get(s.holderId);
    const r =
      byItem.get(s.itemId) ??
      ({ itemId: s.itemId, name: s.itemName, itemClass: s.itemClass, unit: s.unitName, people: 0, contractors: 0, warehouse: 0, bad: 0 } as ToolRow);
    if (s.condition === "damaged" || s.condition === "lost") r.bad += s.qty;
    else if (h?.kind === "warehouse") r.warehouse += s.qty;
    else if (h?.kind === "party") r.contractors += s.qty;
    else r.people += s.qty;
    byItem.set(s.itemId, r);
  }

  const durable = [...items.values()].filter((i) => i.itemClass !== "consumable");
  return (
    <>
      <PageHeader title="العدة" description="العدة والأصول تُسلَّم وتُرجَع ولا تُستهلك. الأرقام من حركات التسليم المؤكدة." />
      <ToolsView
        rows={[...byItem.values()].sort((a, b) => a.name.localeCompare(b.name, "ar"))}
        serials={((serials ?? []) as { id: string; serial_no: string; condition: SerialTool["condition"]; notes: string | null; item_id: string }[]).map((t) => ({
          id: t.id,
          serialNo: t.serial_no,
          condition: t.condition,
          notes: t.notes,
          itemName: items.get(t.item_id)?.name ?? "—",
        }))}
        toolItems={durable.map((i) => ({ id: i.id, name: i.name })).sort((a, b) => a.name.localeCompare(b.name, "ar"))}
        canEdit={user.isAdmin || user.permissions.has("projects.edit") || user.permissions.has("warehouse.edit")}
        initialTab={sp.tab === "serials" ? "serials" : "stock"}
      />
    </>
  );
}
