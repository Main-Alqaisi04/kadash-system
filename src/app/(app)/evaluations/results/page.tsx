import { ExportMenu } from "@/components/common/export-menu";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Gauge } from "lucide-react";
import { ArchiveLink } from "@/components/common/archive-link";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { requireScreen } from "@/lib/auth";
import { listCycles } from "@/lib/data/evaluations";
import { AUDIENCE_LABEL } from "@/lib/evaluations";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "نتائج التقييم" };

async function List({ archived }: { archived: boolean }) {
  const cycles = await listCycles(archived);
  if (!cycles.length) return <EmptyState icon={Gauge} title="لا توجد دورات تقييم" description="أرسل فورماً معتمداً من «بناء الفورمات» لتبدأ دورة." />;
  return (
    <div className="space-y-3">
      {cycles.map((c) => {
        const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
        const part = c.total ? Math.round((c.started / c.total) * 100) : 0;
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
                <div className="relative h-full"><div className="absolute inset-y-0 start-0 bg-info/40" style={{ width: `${part}%` }} /><div className="absolute inset-y-0 start-0 bg-success" style={{ width: `${pct}%` }} /></div>
              </div>
              <span className="tabular-nums">
                {c.done} من {c.total} ({pct}٪){c.started > c.done ? ` · ${c.started - c.done} قيد المتابعة` : ""}
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

export default async function Page({ searchParams }: PageProps<"/evaluations/results">) {
  await requireScreen("evaluations.results");
  const archived = (await searchParams).archived === "1";
  return (
    <>
      <PageHeader title="نتائج التقييم" description="كل الدورات ونسبة الإنجاز. افتح دورة لترى كل المراحل والنتيجة النهائية بالألوان." actions={<ExportMenu section="evaluations" />} />
      <ArchiveLink base="/evaluations/results" on={archived} />
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <List archived={archived} />
      </Suspense>
    </>
  );
}
