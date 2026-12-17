import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { getHolders, getStock } from "@/lib/data/stock";
import { ToolsView, type ToolRow } from "./tools-view";

export const metadata: Metadata = { title: "العدة" };

/** Durable items (عدة): handed over and returned, never consumed. Numbers come from the confirmed movements. */
export default async function ToolsPage() {
  await requireScreen("projects.tools");
  const [stock, holders] = await Promise.all([getStock(), getHolders()]);

  const byItem = new Map<string, ToolRow>();
  for (const s of stock) {
    if (s.itemClass === "consumable") continue;
    const h = holders.get(s.holderId);
    if (h?.kind === "warehouse") continue; // the list is about what is out with people and contractors
    const r = byItem.get(s.itemId) ?? { itemId: s.itemId, name: s.itemName, unit: s.unitName, people: 0, contractors: 0, bad: 0 };
    if (s.condition === "damaged" || s.condition === "lost") r.bad += s.qty;
    else if (h?.kind === "party") r.contractors += s.qty;
    else r.people += s.qty;
    byItem.set(s.itemId, r);
  }
  return (
    <>
      <PageHeader title="العدة" description="العدة تُسلَّم وتُرجَع ولا تُستهلك. الأرقام من حركات التسليم المؤكدة." />
      <ToolsView rows={[...byItem.values()].sort((a, b) => a.name.localeCompare(b.name, "ar"))} />
    </>
  );
}
