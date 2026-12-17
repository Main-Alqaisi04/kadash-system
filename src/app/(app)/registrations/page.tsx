import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireAdmin } from "@/lib/auth";
import { getDepartments, getRoles, listRegistrations, listUsers } from "@/lib/data/admin";
import { listProjects, listWarehouses } from "@/lib/data/projects";
import { RegistrationsView } from "./registrations-view";

export const metadata: Metadata = { title: "طلبات التسجيل" };

export default async function RegistrationsPage() {
  await requireAdmin();
  const [requests, roles, departments, users, projects, warehouses] = await Promise.all([
    listRegistrations(), getRoles(), getDepartments(), listUsers(), listProjects(), listWarehouses(),
  ]);
  const pending = requests.filter((r) => r.status === "pending").length;
  return (
    <>
      <PageHeader title="طلبات التسجيل" description={pending ? `${pending} طلب بانتظار موافقتك.` : "لا توجد طلبات بانتظارك."} />
      <RegistrationsView
        requests={requests}
        roles={roles}
        departments={departments}
        managers={users.filter((u) => u.isActive).map((u) => ({ id: u.id, fullName: u.fullName, username: u.username, roleName: u.roleName }))}
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
        warehouses={warehouses.filter((w) => w.active).map((w) => ({ id: w.id, name: w.name }))}
      />
    </>
  );
}
