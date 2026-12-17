import type { Metadata } from "next";
import Link from "next/link";
import { LogIn, LogOut, PackageCheck, TriangleAlert } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { listProjects } from "@/lib/data/projects";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { GateForm } from "./gate-form";

export const metadata: Metadata = { title: "حركة البوابة" };

/** شاشة الحارس (R1 65): three big buttons: دخول / خروج, استلام بضاعة, بلاغ مشكلة. */
export default async function Page({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const user = await requireScreen("warehouse.gate");
  const { d } = await searchParams;
  const supabase = await createClient();
  const [projects, { data: logs }] = await Promise.all([listProjects(), supabase.from("site_logs").select("id, direction, subject, note, created_at, projects(name)").order("created_at", { ascending: false }).limit(15)]);
  const big = "flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-center text-lg font-bold shadow-card";
  const mode = d === "in" || d === "out" ? d : null;
  return (
    <>
      <PageHeader title="حركة البوابة" description="سجّل كل دخول وخروج بضغطة، واستلم البضاعة، وبلّغ عن أي مشكلة." />
      <nav className="grid grid-cols-2 gap-2" aria-label="الإجراءات">
        <Link href="/guard?d=in" className={cn(big, "bg-success text-white")}><LogIn className="size-8" aria-hidden />دخول</Link>
        <Link href="/guard?d=out" className={cn(big, "bg-primary text-primary-foreground")}><LogOut className="size-8" aria-hidden />خروج</Link>
        {(user.isAdmin || user.access.has("warehouse.receive")) && <Link href="/warehouse/receive" className={cn(big, "bg-info text-white")}><PackageCheck className="size-8" aria-hidden />استلام بضاعة</Link>}
        {(user.isAdmin || user.access.has("reports.new")) && <Link href="/report" className={cn(big, "bg-danger text-white")}><TriangleAlert className="size-8" aria-hidden />بلاغ مشكلة</Link>}
      </nav>
      {mode && (projects.length ? <GateForm direction={mode} projects={projects.map((p) => ({ id: p.id, name: p.name }))} /> : <EmptyState title="لا يوجد مشروع مرتبط بك" description="اطلب من الأدمن ربطك بمشروع." />)}
      <section className="space-y-2">
        <h2 className="text-lg font-bold">آخر الحركات</h2>
        {!logs?.length ? <p className="rounded-lg border bg-card p-4 text-muted-foreground">لا توجد حركات بعد.</p> : (
          <ul className="space-y-2">
            {(logs as unknown as { id: string; direction: string; subject: string; note: string | null; created_at: string; projects: { name: string } | null }[]).map((l) => (
              <li key={l.id} className="flex items-start gap-3 rounded-xl border bg-card p-3">
                <span className={cn("mt-0.5 rounded-full px-3 py-1 text-sm font-bold", l.direction === "in" ? "bg-success/15 text-success" : "bg-info/15 text-info")}>{l.direction === "in" ? "دخول" : "خروج"}</span>
                <span className="min-w-0 flex-1">
                  <b className="block break-words">{l.subject}</b>
                  <span className="text-sm text-muted-foreground">{l.projects?.name} · {formatDateTime(l.created_at)}{l.note ? ` · ${l.note}` : ""}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
