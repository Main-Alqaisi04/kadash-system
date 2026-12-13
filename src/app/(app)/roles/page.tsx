import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/common/states";
import { requireAdmin } from "@/lib/auth";
import { getRoles, listUsers } from "@/lib/data/admin";
import { KIND_LABEL } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { NewRoleButton } from "./new-role-button";

export const metadata: Metadata = { title: "الأدوار" };


export default async function RolesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [roles, users, us, uo] = await Promise.all([
    getRoles(),
    listUsers(),
    supabase.from("user_screens").select("user_id").not("visible", "is", null),
    supabase.from("user_permission_overrides").select("user_id"),
  ]);
  const withOverrides = new Set([...(us.data ?? []), ...(uo.data ?? [])].map((r) => r.user_id as string));

  return (
    <>
      <PageHeader
        title="الأدوار"
        description="الواجهات والصلاحيات الافتراضية لكل دور. تغييرها يطبَّق على كل من في الدور بدون استثناء فردي."
        actions={<NewRoleButton />}
      />
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {roles.map((r) => {
          const members = users.filter((u) => u.roleId === r.id);
          const custom = members.filter((u) => withOverrides.has(u.id)).length;
          return (
            <li key={r.id}>
              <Link
                href={`/roles/${r.id}`}
                className="flex h-full items-center gap-3 rounded-lg border bg-card p-4 shadow-card transition-colors hover:border-primary/40"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <ShieldCheck className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-lg font-bold">{r.name_ar}</span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[13px] text-muted-foreground">{KIND_LABEL[r.kind]}</span>
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    <span className="qty">{members.length}</span> مستخدمين
                    {custom > 0 && (
                      <>
                        {" · "}
                        <span className="text-info">
                          <span className="qty">{custom}</span> لديهم استثناءات
                        </span>
                      </>
                    )}
                  </span>
                </span>
                <ChevronLeft className="size-5 text-muted-foreground" />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
