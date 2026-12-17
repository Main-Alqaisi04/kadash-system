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
  const { view, new: onlyNew } = await searchParams;
  const [all, roles, departments] = await Promise.all([listUsers(), getRoles(), getDepartments()]);
  const since = new Date(new Date().setDate(new Date().getDate() - 7)).toISOString();
  const users = onlyNew === "1" ? all.filter((u) => u.createdAt > since) : all;
  return (
    <>
      <PageHeader
        title="المستخدمون"
        description={onlyNew === "1" ? `${users.length} مستخدم جديد خلال ٧ أيام.` : `${users.length} مستخدم. الأدمن فقط ينشئ الحسابات.`}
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
