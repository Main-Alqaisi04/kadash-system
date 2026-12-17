import type { Metadata } from "next";
import { Suspense } from "react";
import { Palette } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { ExportMenu } from "@/components/common/export-menu";
import { DesignBoard } from "@/components/customers/design-board";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { listDesignRequests } from "@/lib/data/design";

export const metadata: Metadata = { title: "طلبات التصميم" };

async function List({ status }: { status: string }) {
  const rows = await listDesignRequests({ status });
  if (!rows.length) return <EmptyState icon={Palette} title="لا توجد طلبات تصميم" description="تظهر هنا الطلبات القادمة من رابط البوابة أو الملصق عندما يتيح «طلب تصميم»." />;
  return <DesignBoard rows={rows} />;
}

export default async function Page({ searchParams }: PageProps<"/customers/design">) {
  await requireScreen("customers.design");
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "open";
  return (
    <>
      <PageHeader title="طلبات التصميم" description="طلبات الزبائن من البوابة: جديد ← قيد التنفيذ ← تم." actions={<ExportMenu section="design" />} />
      <div className="mb-3">
        <LiveRefresh tables={["design_requests"]} />
      </div>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="تصفية الحالة">
        {([["open", "المفتوحة"], ["new", "جديد"], ["in_progress", "قيد التنفيذ"], ["done", "تم"], ["all", "الكل"]] as const).map(([k, l]) => (
          <a key={k} href={`/customers/design?status=${k}`} aria-current={status === k ? "page" : undefined} className={`flex h-11 items-center rounded-full border px-4 font-medium ${status === k ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted"}`}>{l}</a>
        ))}
      </nav>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <List status={status} />
      </Suspense>
    </>
  );
}
