import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDepartments, getRoles, getSettings, listUsers } from "@/lib/data/admin";
import { listParties, listProjects, listVehicles, listWarehouses } from "@/lib/data/projects";
import type { AllSettings } from "@/lib/settings";
import { DEFAULT_NAME, getBranding } from "@/lib/branding";
import { getAdminSecurity } from "@/lib/admin-security";
import { mailConfigured } from "@/lib/mail";
import { createAdminClient } from "@/lib/supabase/admin";
import { SettingsTabs } from "./settings-tabs";

export const metadata: Metadata = { title: "الإعدادات" };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  await requireAdmin();
  const sp = await searchParams;
  const me = await requireAdmin();
  const supabase = await createClient();
  const brand = await getBranding();
  const [settings, roles, departments, users, warehouses, vehicles, parties, projects] = await Promise.all([
    getSettings(),
    getRoles(),
    getDepartments(),
    listUsers(),
    listWarehouses(),
    listVehicles(),
    listParties(),
    listProjects(),
  ]);
  const [{ data: roleScreens }, { data: userScreens }] = await Promise.all([
    supabase.from("role_screens").select("role_id, screen_key, visible, placement, sort_order"),
    supabase.from("user_screens").select("user_id, screen_key, visible, placement, sort_order"),
  ]);
  const sec = await getAdminSecurity(createAdminClient());
  const usedDepartments = new Set(users.map((u) => u.departmentId).filter(Boolean) as string[]);
  return (
    <>
      <PageHeader title="الإعدادات" description="كل تغيير هنا يُسجَّل في سجل التعديلات ويمكن التراجع عنه." />
      <SettingsTabs
        initialTab={typeof sp.tab === "string" ? sp.tab : "company"}
        settings={settings as AllSettings}
        roles={roles.filter((r) => r.kind !== "employee")}
        departments={departments.map((d) => ({ ...d, used: usedDepartments.has(d.id) }))}
        aiKeySet={Boolean(process.env.AI_API_KEY)}
        security={{
          emailCode: sec.email_code,
          testedAt: sec.tested_at,
          mailReady: mailConfigured(),
          admins: users.filter((u) => u.isActive && u.kind === "admin").map((u) => ({ id: u.id, name: u.fullName, hasEmail: !!u.contactEmail })),
        }}
        labels={(settings.labels as Record<string, string>) ?? {}}
        brand={{ name: brand.name === DEFAULT_NAME ? "" : brand.name, logoUrl: brand.logoUrl }}
        menus={{
          roles: roles.map((r) => ({ id: r.id, key: r.key, name: r.name_ar, kind: r.kind })),
          users: users.filter((u) => u.isActive).map((u) => ({ id: u.id, name: u.fullName, roleId: u.roleId })),
          roleScreens: (roleScreens ?? []) as never,
          userScreens: (userScreens ?? []) as never,
          meId: me.id,
        }}
        structure={{
          warehouses,
          vehicles,
          parties,
          projects: projects.map((x) => ({ id: x.id, name: x.name })),
          people: users.filter((u) => u.isActive).map((u) => ({ id: u.id, name: u.fullName, roleKeys: u.roleKeys })),
        }}
      />
    </>
  );
}
