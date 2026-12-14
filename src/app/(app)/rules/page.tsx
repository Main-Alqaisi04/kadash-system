import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { RulesManager } from "@/components/requests/rules-manager";
import { listUnits } from "@/lib/data/items";
import { requireScreen } from "@/lib/auth";
import { listApartmentTypes, listProjects } from "@/lib/data/projects";
import { getItemOptions, listRules } from "@/lib/data/waste";

export const metadata: Metadata = { title: "ضوابط الاستهلاك" };

export default async function Page() {
  const user = await requireScreen("projects.rules");
  const [rules, items, types, projects, units] = await Promise.all([listRules(), getItemOptions(true), listApartmentTypes(), listProjects(), listUnits()]);
  return (
    <>
      <PageHeader title="ضوابط الاستهلاك" description="الكمية المتوقعة لكل مادة مستهلكة حسب نموذج الشقة، وأرقام الأخضر (حتى كم) والأصفر (حتى كم) والأحمر (فوق ذلك)." />
      <RulesManager rules={rules} items={items} types={types.map((t) => ({ id: t.id, name: t.name }))} projects={projects.map((p) => ({ id: p.id, name: p.name }))} units={units.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name }))} canEdit={user.isAdmin} />
    </>
  );
}
