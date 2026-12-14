import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { RulesManager } from "@/components/requests/rules-manager";
import { requireScreen } from "@/lib/auth";
import { listApartmentTypes, listProjects } from "@/lib/data/projects";
import { getItemOptions, listRules } from "@/lib/data/waste";

export const metadata: Metadata = { title: "ضوابط الاستهلاك" };

export default async function Page() {
  const user = await requireScreen("projects.rules");
  const [rules, items, types, projects] = await Promise.all([listRules(), getItemOptions(true), listApartmentTypes(), listProjects()]);
  return (
    <>
      <PageHeader title="ضوابط الاستهلاك" description="الكمية المتوقعة لكل مادة مستهلكة حسب نموذج الشقة، وحدود اللون الأخضر والأصفر والأحمر." />
      <RulesManager rules={rules} items={items} types={types.map((t) => ({ id: t.id, name: t.name }))} projects={projects.map((p) => ({ id: p.id, name: p.name }))} canEdit={user.isAdmin} />
    </>
  );
}
