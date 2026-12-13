import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireAdmin } from "@/lib/auth";
import { getDepartments, getRoles, getSettings, listUsers } from "@/lib/data/admin";
import type { AllSettings } from "@/lib/settings";
import { SettingsTabs } from "./settings-tabs";

export const metadata: Metadata = { title: "الإعدادات" };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  await requireAdmin();
  const sp = await searchParams;
  const [settings, roles, departments, users] = await Promise.all([getSettings(), getRoles(), getDepartments(), listUsers()]);
  const usedDepartments = new Set(users.map((u) => u.departmentId).filter(Boolean) as string[]);
  return (
    <>
      <PageHeader title="الإعدادات" description="كل تغيير هنا يُسجَّل في سجل التعديلات ويمكن التراجع عنه." />
      <SettingsTabs
        initialTab={typeof sp.tab === "string" ? sp.tab : "sla"}
        settings={settings as AllSettings}
        roles={roles.filter((r) => r.kind !== "employee")}
        departments={departments.map((d) => ({ ...d, used: usedDepartments.has(d.id) }))}
        aiKeySet={Boolean(process.env.AI_API_KEY)}
      />
    </>
  );
}
