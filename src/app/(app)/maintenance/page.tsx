import { ExportMenu } from "@/components/common/export-menu";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Inbox } from "lucide-react";
import { ArchiveLink } from "@/components/common/archive-link";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { InternalTicket } from "@/components/maintenance/internal-ticket";
import { TicketCard } from "@/components/maintenance/ticket-card";
import { buttonVariants } from "@/components/ui/button";
import { requireScreen } from "@/lib/auth";
import { listProjects } from "@/lib/data/projects";
import { listTickets } from "@/lib/data/maintenance";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "وارد التذاكر" };

const TABS = [
  ["open", "المفتوحة"],
  ["new", "الجديدة"],
  ["in_progress", "قيد التنفيذ"],
  ["done", "تمت"],
  ["all", "الكل"],
] as const;

async function List({ status, urgent, late, archived }: { status: string; urgent: boolean; late: boolean; archived: boolean }) {
  const rows = await listTickets({ status: status === "all" ? undefined : status, urgent, late, archived });
  // portal tickets with an unmatched apartment first: they need a human
  rows.sort((a, b) => Number(b.matchStatus === "unmatched" && b.status === "new") - Number(a.matchStatus === "unmatched" && a.status === "new"));
  if (!rows.length) return <EmptyState icon={Inbox} title="لا توجد تذاكر" description="تصل هنا طلبات الزبائن من البوابة والطلبات الداخلية." />;
  return (
    <div className="space-y-3">
      {rows.map((t) => (
        <TicketCard key={t.id} t={t} />
      ))}
    </div>
  );
}

export default async function Page({ searchParams }: PageProps<"/maintenance">) {
  await requireScreen("maintenance.inbox");
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "open";
  const urgent = sp.priority === "urgent";
  const late = sp.late === "1";
  const archived = sp.archived === "1";
  const supabase = await createClient();
  const [projects, { data: setting }] = await Promise.all([listProjects(), supabase.from("settings").select("value").eq("key", "maintenance").maybeSingle()]);
  const types = ((setting?.value as { problem_types?: string[] } | null)?.problem_types ?? []).filter(Boolean);
  return (
    <>
      <PageHeader
        title="وارد التذاكر"
        description="طلبات الزبائن من البوابة والطلبات الداخلية في مكان واحد."
        actions={<div className="flex flex-wrap gap-2"><ExportMenu section="maintenance" /><InternalTicket projects={projects.filter((p) => p.status === "active").map((p) => ({ id: p.id, name: p.name }))} problemTypes={types.length ? types : ["كهرباء", "سباكة", "أخرى"]} /></div>}
      />
      <div className="mb-3 space-y-3">
        <LiveRefresh tables={["maintenance_tickets"]} />
        <div className="flex flex-wrap gap-2" role="tablist">
          {TABS.map(([k, label]) => (
            <Link key={k} href={`/maintenance?status=${k}`} role="tab" aria-selected={status === k} className={buttonVariants({ variant: status === k ? "default" : "outline" })}>
              {label}
            </Link>
          ))}
        </div>
      </div>
      <ArchiveLink base="/maintenance" on={archived} />
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <List status={status} urgent={urgent} late={late} archived={archived} />
      </Suspense>
    </>
  );
}
