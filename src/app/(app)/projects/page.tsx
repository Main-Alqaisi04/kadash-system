import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { listUsers } from "@/lib/data/admin";
import { listProjects } from "@/lib/data/projects";
import { getHolders } from "@/lib/data/stock";
import { ProjectsList } from "./projects-list";

export const metadata: Metadata = { title: "المشاريع" };

export default async function ProjectsPage() {
  const user = await requireScreen("projects.list");
  const canEdit = user.isAdmin || user.permissions.has("projects.edit");
  const [projects, holders, users] = await Promise.all([
    listProjects(),
    getHolders(),
    canEdit ? listUsers() : Promise.resolve([]),
  ]);
  const holderCount = new Map<string, number>();
  for (const h of holders.values()) if (h.projectId) holderCount.set(h.projectId, (holderCount.get(h.projectId) ?? 0) + 1);
  return (
    <>
      <PageHeader title="المشاريع" description={`${projects.length} مشروع. افتح المشروع لترى مبانيه وشققه وفريقه وعهدته.`} />
      <ProjectsList
        projects={projects.map((p) => ({ ...p, holders: holderCount.get(p.id) ?? 0 }))}
        managers={users.filter((u) => u.roleKeys.includes("project_manager") && u.isActive).map((u) => ({ id: u.id, name: u.fullName }))}
        canEdit={canEdit}
      />
    </>
  );
}
