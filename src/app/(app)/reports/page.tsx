import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TriangleAlert } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { StatusBadge, stripeClass } from "@/components/common/status-badge";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { buttonVariants } from "@/components/ui/button";
import { requireScreen } from "@/lib/auth";
import { listIncidents } from "@/lib/data/waste";
import { formatNumber, formatRelative } from "@/lib/format";
import { INCIDENT_KIND_UI, INCIDENT_STATUS_UI } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "قائمة البلاغات" };

const TABS = [
  { key: "active", label: "المفتوحة" },
  { key: "closed", label: "المغلقة" },
  { key: "", label: "الكل" },
];

async function List({ status, kind }: { status: string; kind: string }) {
  const rows = await listIncidents({ status, kind });
  if (!rows.length) return <EmptyState icon={TriangleAlert} title="لا توجد بلاغات" description="تظهر هنا بلاغات التلف والفقد والنقص عند الاستلام." />;
  return (
    <div className="space-y-3">
      {rows.map((r) => {
        const k = INCIDENT_KIND_UI[r.kind];
        return (
          <Link key={r.id} href={`/reports/${r.id}`} className={cn("block rounded-lg border border-s-4 bg-card p-4 shadow-card hover:bg-muted/40", stripeClass[k.tone])}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone={k.tone}>{k.label}</StatusBadge>
                <StatusBadge tone={INCIDENT_STATUS_UI[r.status].tone}>{INCIDENT_STATUS_UI[r.status].label}</StatusBadge>
              </div>
              <span className="text-sm text-muted-foreground" suppressHydrationWarning>
                {r.docNo} · {formatRelative(r.createdAt)}
              </span>
            </div>
            <h3 className="mt-2 text-lg font-bold">
              {r.itemName ?? (r.transferDocNo ? `استلام ${r.transferDocNo}` : "—")}
              {r.qty != null && (
                <span className="ms-2 font-normal text-muted-foreground">
                  {formatNumber(r.qty)} {r.unitName}
                </span>
              )}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">{[r.reporterName, r.reason ?? r.comment].filter(Boolean).join(" · ")}</p>
          </Link>
        );
      })}
    </div>
  );
}

export default async function Page({ searchParams }: PageProps<"/reports">) {
  await requireScreen("reports.list");
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "active";
  const kind = typeof sp.kind === "string" ? sp.kind : "";
  const href = (s: string, k: string) => `/reports?status=${s || "all"}${k ? `&kind=${k}` : ""}`;
  return (
    <>
      <PageHeader title="قائمة البلاغات" description="التلف والفقد والنقص عند الاستلام، من الفتح حتى الإغلاق." actions={<div className="flex flex-wrap gap-2"><Link href="/shortages" className={buttonVariants({ variant: "outline" })}>المواد الناقصة</Link><Link href="/report" className={buttonVariants({ variant: "danger" })}>بلاغ جديد</Link></div>} />
      <div className="mb-3 space-y-3">
        <LiveRefresh tables={["incidents"]} />
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="الحالة">
          {TABS.map((t) => (
            <Link key={t.label} href={href(t.key, kind)} role="tab" aria-selected={(status === "all" ? "" : status) === t.key} className={buttonVariants({ variant: (status === "all" ? "" : status) === t.key ? "default" : "outline" })}>
              {t.label}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {[["", "كل الأنواع"], ...Object.entries(INCIDENT_KIND_UI).map(([k, v]) => [k, v.label])].map(([k, label]) => (
            <Link key={k} href={href(status === "all" ? "" : status, k)} className={buttonVariants({ variant: kind === k ? "secondary" : "ghost", size: "sm" })}>
              {label}
            </Link>
          ))}
        </div>
      </div>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <List status={status === "all" ? "" : status} kind={kind} />
      </Suspense>
    </>
  );
}
