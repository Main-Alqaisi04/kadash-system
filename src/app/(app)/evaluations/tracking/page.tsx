import type { Metadata } from "next";
import Link from "next/link";
import { Gauge } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Stages } from "@/components/dashboard/eval-tracker";
import { requireScreen } from "@/lib/auth";
import { getTrackedCycles } from "@/lib/data/eval-tracking";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "متابعة التقييم" };

const STATUS_LABEL: Record<string, string> = { self_1: "لم يبدأ", manager_1: "بانتظار المدير", self_2: "المرحلة الثانية", manager_2: "بانتظار المدير (٢)" };

/** All open forms, each with its stages and who is still pending; every person opens their evaluation. */
export default async function Page() {
  await requireScreen("evaluations.results");
  const cycles = await getTrackedCycles();
  return (
    <>
      <PageHeader title="متابعة التقييم" description="كل الفورمات المفتوحة ومراحلها ومن لم يُنهِ." />
      {!cycles.length ? (
        <EmptyState icon={Gauge} title="لا توجد دورة مفتوحة" description="أرسل فورماً معتمداً من «بناء الفورمات»." />
      ) : (
        <div className="space-y-4">
          {cycles.map((c) => (
            <section key={c.id} className="space-y-3 rounded-xl border bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/evaluations/results/${c.id}`} className="min-w-0 text-lg font-bold hover:underline">
                  <span className="me-2 inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-primary-soft px-2 text-sm text-primary">{c.label}</span>
                  <span className="break-words">{c.name}</span>
                </Link>
                <StatusBadge tone={c.late ? "danger" : "info"}>{c.late ? "متأخرة" : `ينتهي ${formatDate(c.endsOn)}`}</StatusBadge>
              </div>
              <Stages cycle={c} />
              {c.waiting.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="لم يُنهوا">
                  {c.waiting.map((w) => (
                    <li key={w.id}>
                      <Link href={`/evaluations/${w.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm hover:bg-muted">
                        {w.name}
                        <span className="text-xs text-muted-foreground">{STATUS_LABEL[w.status] ?? ""}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
