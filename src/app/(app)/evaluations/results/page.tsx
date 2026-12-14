import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Gauge } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { listCycles } from "@/lib/data/evaluations";
import { AUDIENCE_LABEL } from "@/lib/evaluations";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "نتائج التقييم" };

async function List() {
  const cycles = await listCycles();
  if (!cycles.length) return <EmptyState icon={Gauge} title="لا توجد دورات تقييم" description="أرسل فورماً معتمداً من «بناء الفورمات» لتبدأ دورة." />;
  return (
    <div className="space-y-3">
      {cycles.map((c) => {
        const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
        return (
          <Link key={c.id} href={`/evaluations/results/${c.id}`} className="block rounded-lg border bg-card p-4 hover:bg-muted/40" data-cycle={c.name}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-lg font-bold">{c.name}</div>
                <div className="text-muted-foreground">
                  {formatDate(c.startsOn)} – {formatDate(c.endsOn)} · {AUDIENCE_LABEL[c.audience] ?? ""} · {c.templateName}
                </div>
              </div>
              <div className="flex gap-2">
                {c.late > 0 && <StatusBadge tone="danger">{c.late} متأخر</StatusBadge>}
                <StatusBadge tone={c.status === "open" ? "info" : "neutral"}>{c.status === "open" ? "مفتوحة" : "مغلقة"}</StatusBadge>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full bg-success" style={{ width: `${pct}%` }} />
              </div>
              <span className="tabular-nums">
                {c.done} من {c.total} ({pct}٪)
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

export default async function Page() {
  await requireScreen("evaluations.results");
  return (
    <>
      <PageHeader title="نتائج التقييم" description="كل الدورات ونسبة الإنجاز. افتح دورة لترى كل المراحل والنتيجة النهائية بالألوان." />
      <div className="mb-3">
        <LiveRefresh tables={["evaluations", "evaluation_cycles"]} />
      </div>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <List />
      </Suspense>
    </>
  );
}
