import type { Metadata } from "next";
import { Suspense } from "react";
import { UserCheck } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { TicketCard } from "@/components/maintenance/ticket-card";
import { requireScreen } from "@/lib/auth";
import { listTickets } from "@/lib/data/maintenance";

export const metadata: Metadata = { title: "الإسناد" };

async function List() {
  const rows = await listTickets({ unassigned: true });
  if (!rows.length) return <EmptyState icon={UserCheck} title="كل التذاكر مسندة" description="التذاكر الجديدة غير المسندة تظهر هنا." />;
  return (
    <div className="space-y-3">
      {rows.map((t) => (
        <TicketCard key={t.id} t={t} href={`/maintenance/${t.id}?assign=1`} />
      ))}
    </div>
  );
}

export default async function Page() {
  await requireScreen("maintenance.assign");
  return (
    <>
      <PageHeader title="الإسناد" description="التذاكر الجديدة بانتظار إسنادها. افتح التذكرة واختر الفني." />
      <div className="mb-3">
        <LiveRefresh tables={["maintenance_tickets"]} />
      </div>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <List />
      </Suspense>
    </>
  );
}
