import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { getSettings } from "@/lib/data/admin";
import { listItems, listUnits } from "@/lib/data/items";
import type { AllSettings } from "@/lib/settings";
import { ItemsView } from "./items-view";

export const metadata: Metadata = { title: "المواد" };

export default async function ItemsPage({ searchParams }: PageProps<"/items">) {
  const user = await requireScreen("projects.items");
  const sp = await searchParams;
  const [items, units, settings] = await Promise.all([listItems(), listUnits(), getSettings()]);
  const prices = Boolean((settings as AllSettings).features?.prices);
  return (
    <>
      <PageHeader
        title="المواد"
        description={`${items.length} مادة. المستهلكة تُصرف وتُستهلك، والأصول والعدة تُسلَّم وتُرجَع.`}
      />
      <ItemsView
        items={items}
        units={units}
        canEdit={user.isAdmin || user.permissions.has("projects.edit") || user.permissions.has("warehouse.edit")}
        canExport={user.isAdmin || user.permissions.has("projects.export") || user.permissions.has("warehouse.export")}
        prices={prices}
        initialTab={sp.tab === "units" ? "units" : "items"}
      />
    </>
  );
}
