import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { getSettings } from "@/lib/data/admin";
import { getPickerExtras } from "@/lib/data/picker";
import { listGroups, listItems, listPendingItems, listUnits } from "@/lib/data/items";
import type { AllSettings } from "@/lib/settings";
import { ItemsView } from "./items-view";

export const metadata: Metadata = { title: "المواد" };

export default async function ItemsPage({ searchParams }: PageProps<"/items">) {
  const user = await requireScreen("projects.items");
  const sp = await searchParams;
  const [items, units, settings, groups, pendingItems, extras] = await Promise.all([listItems(), listUnits(), getSettings(), listGroups(), listPendingItems(), getPickerExtras()]);
  const prices = Boolean((settings as AllSettings).features?.prices);
  return (
    <>
      <PageHeader
        title="المواد"
        description={`${items.length} مادة. «مواد» تُصرف وتُستهلك، و«عدة» تُسلَّم وتُرجَع.`}
      />
      <ItemsView
        items={items}
        units={units}
        groups={groups}
        pendingItems={pendingItems}
        kits={extras.kits}
        isAdmin={user.isAdmin}
        canEdit={user.isAdmin || user.permissions.has("projects.edit") || user.permissions.has("warehouse.edit")}
        canExport={user.isAdmin || user.permissions.has("projects.export") || user.permissions.has("warehouse.export")}
        prices={prices}
        initialEdit={typeof sp.edit === "string" ? sp.edit : null}
        initialTab={sp.review ? "review" : ["units", "groups", "review", "kits"].includes(String(sp.tab)) ? String(sp.tab) : "items"}
      />
    </>
  );
}
