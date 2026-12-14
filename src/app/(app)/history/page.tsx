import type { Metadata } from "next";
import Link from "next/link";
import { History as HistoryIcon } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { requireScreen } from "@/lib/auth";
import { getHistory, HISTORY_KIND_LABEL } from "@/lib/data/history";
import { formatDate } from "@/lib/format";
import { ArchiveButton } from "./archive-button";
import { ExportBar } from "./export-bar";

export const metadata: Metadata = { title: "السجل (History)" };

export default async function HistoryPage({ searchParams }: PageProps<"/history">) {
  const user = await requireScreen("admin.history");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const filters = { q: one("q"), kind: one("kind"), from: one("from"), to: one("to"), archived: one("archived") === "1" };
  const rows = await getHistory(filters);
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v).map(([k, v]) => [k, v === true ? "1" : String(v)])).toString();
  const exportRows = rows.map((r) => [HISTORY_KIND_LABEL[r.kind], r.refNo, r.title, r.detail ?? "", r.closedAt ? formatDate(r.closedAt) : "", r.archivedAt ? formatDate(r.archivedAt) : ""]);

  return (
    <>
      <PageHeader title="السجل (History)" description="العمليات المكتملة والمعتمدة بكل تفاصيلها. لا يُحذف شيء، والأدمن فقط ينقل إلى الأرشيف." actions={<ExportBar rows={exportRows} pdfHref={`/api/pdf/history?${qs}`} />} />
      <form className="mb-4 grid gap-2 md:grid-cols-6" method="get">
        <input name="q" defaultValue={filters.q} placeholder="بحث: رقم السند أو التذكرة أو نص" className="h-12 rounded-md border bg-background px-3 md:col-span-2" />
        <select name="kind" defaultValue={filters.kind} className="h-12 rounded-md border bg-background px-3" aria-label="النوع">
          <option value="">كل الأنواع</option>
          {Object.entries(HISTORY_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <input type="date" name="from" defaultValue={filters.from} aria-label="من تاريخ" className="h-12 rounded-md border bg-background px-3" />
        <input type="date" name="to" defaultValue={filters.to} aria-label="إلى تاريخ" className="h-12 rounded-md border bg-background px-3" />
        <div className="flex items-center gap-2">
          {user.isAdmin && (
            <label className="flex items-center gap-1"><input type="checkbox" name="archived" value="1" defaultChecked={filters.archived} /> المؤرشفة</label>
          )}
          <button className="h-12 flex-1 rounded-md bg-primary px-4 font-bold text-primary-foreground">بحث</button>
        </div>
      </form>
      {!rows.length ? (
        <EmptyState icon={HistoryIcon} title="لا توجد عمليات مطابقة" />
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={`${r.kind}-${r.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone="success">مغلق</StatusBadge>
                  <span className="font-bold" dir="ltr">{r.refNo}</span>
                  <span>{HISTORY_KIND_LABEL[r.kind]} · {r.title}</span>
                </div>
                {r.detail && <p className="mt-1 truncate text-sm text-muted-foreground">{r.detail}</p>}
                <p className="text-sm text-muted-foreground">أُغلق {r.closedAt ? formatDate(r.closedAt) : "—"}{r.archivedAt ? ` · أُرشف ${formatDate(r.archivedAt)}` : ""}</p>
              </div>
              <div className="flex gap-2">
                <Link href={r.href} className="inline-flex h-12 items-center rounded-md border px-4 font-medium hover:bg-muted md:h-10" {...(r.kind === "transfer" ? { target: "_blank" } : {})}>التفاصيل</Link>
                {user.isAdmin && <ArchiveButton kind={r.kind} id={r.id} on={!r.hidden} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
