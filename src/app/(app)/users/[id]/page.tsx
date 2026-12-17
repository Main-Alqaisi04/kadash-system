import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import {
  getAudit,
  getDepartments,
  getNames,
  getRoleDefaults,
  getRoles,
  getTeamIds,
  getUserOverrides,
  listUsers,
  statusOf,
} from "@/lib/data/admin";
import { Suspense } from "react";
import { describe } from "@/lib/audit-format";
import { CardListSkeleton } from "@/components/common/states";
import { CustodyByProject } from "@/components/custody/custody-by-project";
import { listProjects, userProjectLinks } from "@/lib/data/projects";
import { getClearance } from "@/lib/data/clearance";
import { ImpersonateButton } from "./impersonate-button";
import { UserProfile } from "./user-profile";

export const metadata: Metadata = { title: "ملف المستخدم" };

const TABS = ["account", "role", "screens", "perms", "lists", "custody", "clearance", "tasks", "evaluations", "activity"] as const;

export default async function UserProfilePage({ params, searchParams }: PageProps<"/users/[id]">) {
  const me = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [users, roles, departments] = await Promise.all([listUsers(), getRoles(), getDepartments()]);
  const user = users.find((u) => u.id === id);
  if (!user) notFound();

  const [roleDefaults, overrides, teamIds, activity, names, clearance] = await Promise.all([
    getRoleDefaults(user.roleId),
    getUserOverrides(id),
    getTeamIds(id),
    getAudit({ target: id, limit: 50 }),
    getNames(users),
    getClearance(id),
  ]);
  const [projects, links] = await Promise.all([listProjects(), userProjectLinks()]);

  const tab = typeof sp.tab === "string" && (TABS as readonly string[]).includes(sp.tab) ? sp.tab : "account";
  const others = users.filter((u) => u.id !== id);

  return (
    <>
    {me.id !== id && user.isActive && (
      <div className="mb-3 flex justify-end"><ImpersonateButton id={id} name={user.fullName} /></div>
    )}
    <UserProfile
      key={id}
      initialTab={tab}
      isSelf={me.id === id}
      user={{ ...user, status: statusOf(user) }}
      roles={roles}
      departments={departments}
      roleDefaults={roleDefaults}
      overrides={overrides}
      team={users.filter((u) => teamIds.includes(u.id)).map((u) => ({ id: u.id, fullName: u.fullName, roleName: u.roleName, direct: u.managerIds.includes(id) }))}
      people={others.filter((u) => u.isActive).map((u) => ({ id: u.id, fullName: u.fullName, username: u.username, roleName: u.roleName, roleId: u.roleId }))}
      managerCandidates={others
        .filter((u) => u.isActive && !teamIds.includes(u.id))
        .map((u) => ({ id: u.id, fullName: u.fullName, username: u.username, roleName: u.roleName }))}
      allUsers={others.map((u) => ({ id: u.id, fullName: u.fullName, username: u.username, roleName: u.roleName }))}
      clearance={clearance}
      projects={projects.map((p) => ({ id: p.id, name: p.name }))}
      userProjectIds={links.filter((l) => l.user_id === id).map((l) => l.project_id)}
      custody={
        <Suspense fallback={<CardListSkeleton count={2} />}>
          <CustodyByProject userId={id} self={false} />
        </Suspense>
      }
      activity={activity.map((a) => ({ id: a.id, at: a.created_at, text: describe(a, names), actor: a.actor_id ? names.users[a.actor_id] ?? "مستخدم" : "النظام" }))}
    />
    </>
  );
}
