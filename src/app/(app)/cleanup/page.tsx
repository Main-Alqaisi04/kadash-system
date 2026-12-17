import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireAdmin } from "@/lib/auth";
import { listProjects } from "@/lib/data/projects";
import { createClient } from "@/lib/supabase/server";
import { CleanupView } from "./cleanup-view";

export const metadata: Metadata = { title: "تنظيف البيانات" };

/** Admin only: archive or delete old data after an exact preview, an Excel backup and typing «احذف». The ledger, items and users are not here. */
export default async function Page() {
  await requireAdmin();
  const supabase = await createClient();
  const [projects, { data: cycles }, { data: ret }, { data: usage }] = await Promise.all([
    listProjects(),
    supabase.from("evaluation_cycles").select("id, name, short_name").order("created_at", { ascending: false }).limit(60),
    supabase.from("settings").select("value").eq("key", "retention").maybeSingle(),
    supabase.rpc("storage_usage"),
  ]);
  const r = (ret?.value ?? {}) as { notifications_days?: number; audit_days?: number };
  const u = (usage ?? {}) as { db?: number; files?: number };
  return (
    <>
      <PageHeader title="تنظيف البيانات" description="أرشف أو احذف البيانات القديمة بعد ملخص دقيق ونسخة Excel. العهدة والأرصدة والمواد والمستخدمون لا تُحذف من هنا." />
      <CleanupView
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
        cycles={(cycles ?? []).map((c) => ({ id: c.id as string, name: (c.short_name ? `${c.short_name} · ` : "") + (c.name as string) }))}
        retention={{ notifications: r.notifications_days ?? 90, audit: r.audit_days ?? 365 }}
        usage={{ db: Number(u.db ?? 0), files: Number(u.files ?? 0) }}
      />
    </>
  );
}
