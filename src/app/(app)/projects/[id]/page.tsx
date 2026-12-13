import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireScreen } from "@/lib/auth";
import { listUsers } from "@/lib/data/admin";
import { getProject, listApartmentTypes, listParties, projectMembers } from "@/lib/data/projects";
import { getHolders, getStock } from "@/lib/data/stock";
import { ProjectDetail, type HolderSummary } from "./project-detail";

export const metadata: Metadata = { title: "المشروع" };

export default async function ProjectPage({ params, searchParams }: PageProps<"/projects/[id]">) {
  const user = await requireScreen("projects.list");
  const { id } = await params;
  const sp = await searchParams;
  const project = await getProject(id);
  if (!project) notFound();
  const canEdit = user.isAdmin || user.permissions.has("projects.edit");

  const [types, members, parties, holders, users] = await Promise.all([
    listApartmentTypes(),
    projectMembers(id),
    listParties(),
    getHolders(),
    user.isAdmin || canEdit ? listUsers() : Promise.resolve([]),
  ]);
  const projectHolders = [...holders.values()].filter((h) => h.projectId === id);
  const stock = await getStock({ holderIds: projectHolders.map((h) => h.id) });

  const summaries: HolderSummary[] = projectHolders
    .map((h) => {
      const rows = stock.filter((s) => s.holderId === h.id);
      return {
        id: h.id,
        name: h.name,
        roleName: h.roleName,
        kind: h.kind,
        items: new Set(rows.map((r) => r.itemId)).size,
        lines: rows.length,
        pieces: rows.filter((r) => r.unitName !== "متر").reduce((n, r) => n + r.qty, 0),
      };
    })
    .filter((s) => s.lines > 0)
    .sort((a, b) => a.roleName.localeCompare(b.roleName, "ar") || a.name.localeCompare(b.name, "ar"));

  const memberIds = new Set(members.map((m) => m.userId));
  return (
    <ProjectDetail
      project={project}
      types={types.map((t) => ({ id: t.id, name: t.name }))}
      members={members}
      contractors={parties.filter((p) => p.kind === "contractor" && p.projectId === id)}
      custody={summaries}
      candidates={users.filter((u) => u.isActive && u.kind !== "admin" && !memberIds.has(u.id)).map((u) => ({ id: u.id, name: u.fullName, role: u.roleName }))}
      managers={users.filter((u) => u.roleKey === "project_manager" && u.isActive).map((u) => ({ id: u.id, name: u.fullName }))}
      canEdit={canEdit}
      isAdmin={user.isAdmin}
      initialTab={typeof sp.tab === "string" ? sp.tab : "structure"}
    />
  );
}
