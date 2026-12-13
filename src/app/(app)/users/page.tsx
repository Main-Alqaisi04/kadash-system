import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { PageHeader } from "@/components/common/states";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { getRoles, getDepartments, listUsers, statusOf } from "@/lib/data/admin";
import { UsersList } from "./users-list";

export const metadata: Metadata = { title: "المستخدمون" };

export default async function UsersPage({ searchParams }: PageProps<"/users">) {
  await requireAdmin();
  const { view } = await searchParams;
  const [users, roles, departments] = await Promise.all([listUsers(), getRoles(), getDepartments()]);
  return (
    <>
      <PageHeader
        title="المستخدمون"
        description={`${users.length} مستخدم. الأدمن فقط ينشئ الحسابات.`}
        actions={
          <Link href="/users/new" className={buttonVariants()}>
            <UserPlus className="size-5" />
            إضافة مستخدم
          </Link>
        }
      />
      <UsersList
        users={users.map((u) => ({ ...u, status: statusOf(u) }))}
        roles={roles}
        departments={departments}
        initialView={view === "tree" ? "tree" : "levels"}
      />
    </>
  );
}
