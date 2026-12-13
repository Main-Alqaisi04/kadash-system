import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getRoleDefaults, getRoles, listUsers } from "@/lib/data/admin";
import { RoleEditor } from "./role-editor";

export const metadata: Metadata = { title: "الدور" };

export default async function RolePage({ params }: PageProps<"/roles/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const roles = await getRoles();
  const role = roles.find((r) => r.id === id);
  if (!role) notFound();
  const [defaults, users] = await Promise.all([getRoleDefaults(id), listUsers()]);
  return (
    <RoleEditor
      key={id}
      role={role}
      screens={Object.fromEntries(
        Object.entries(defaults.screens)
          .filter(([, v]) => v)
          .map(([k]) => [k, defaults.placement[k] ?? "main"]),
      )}
      perms={defaults.perms}
      memberCount={users.filter((u) => u.roleId === id).length}
    />
  );
}
