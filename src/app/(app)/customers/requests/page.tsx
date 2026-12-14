import type { Metadata } from "next";
import { Suspense } from "react";
import { Wrench } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { TicketCard } from "@/components/maintenance/ticket-card";
import { requireScreen } from "@/lib/auth";
import { listTickets } from "@/lib/data/maintenance";

export const metadata: Metadata = { title: "طلبات صيانة الزبائن" };

async function List() {
  const rows = await listTickets({ source: "portal" });
  rows.sort((a, b) => Number(b.matchStatus === "unmatched") - Number(a.matchStatus === "unmatched"));
  if (!rows.length) return <EmptyState icon={Wrench} title="لا توجد طلبات من الزبائن" description="تظهر هنا طلبات الصيانة القادمة من رابط البوابة، وغير المطابقة أولاً." />;
  return (
    <div className="space-y-3">
      {rows.map((t) => (
        <TicketCard key={t.id} t={t} />
      ))}
    </div>
  );
}

export default async function Page() {
  await requireScreen("customers.requests");
  return (
    <>
      <PageHeader title="طلبات صيانة الزبائن" description="طلبات البوابة العامة. الطلب الذي لم تتطابق شقته يظهر أولاً مع زر الربط داخل التذكرة." />
      <div className="mb-3">
        <LiveRefresh tables={["maintenance_tickets"]} />
      </div>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <List />
      </Suspense>
    </>
  );
}
