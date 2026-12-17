import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireAdmin } from "@/lib/auth";
import { generatePassword } from "@/lib/password";
import { getDepartments, getRoles, listUsers } from "@/lib/data/admin";
import { NewUserForm } from "./new-user-form";

export const metadata: Metadata = { title: "إضافة مستخدم" };

export default async function NewUserPage() {
  await requireAdmin();
  const [roles, departments, users] = await Promise.all([getRoles(), getDepartments(), listUsers()]);
  return (
    <>
      <PageHeader title="إضافة مستخدم" description="ينشئ الأدمن الحساب ويعطي الموظف اسم المستخدم وكلمة المرور." />
      <NewUserForm
        initialPassword={generatePassword()}
        roles={roles}
        departments={departments}
        managers={users
          .filter((u) => u.isActive)
          .map((u) => ({ id: u.id, fullName: u.fullName, username: u.username, roleName: u.roleName }))}
      />
    </>
  );
}
