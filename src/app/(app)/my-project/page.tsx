import type { Metadata } from "next";
import Link from "next/link";
import { ExportMenu } from "@/components/common/export-menu";
import { WhatsAppButton } from "@/components/common/whatsapp-button";
import { EmptyState, PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { listProjects } from "@/lib/data/projects";
import { getProjectWeek } from "@/lib/data/project-week";
import { getHolders, getStock } from "@/lib/data/stock";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "مشروعي" };

/** مشروعي (R1 66): what sits at my project (per floor / apartment) and the light weekly report as Excel. */
export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireScreen("projects.requests");
  const { p } = await searchParams;
  const projects = await listProjects();
  const project = projects.find((x) => x.id === p) ?? projects[0];
  if (!project) return (<><PageHeader title="مشروعي" /><EmptyState title="لا يوجد مشروع مرتبط بك" description="اطلب من الأدمن ربطك بمشروع." /></>);
  const [holders, stock, week] = await Promise.all([getHolders(), getStock(), getProjectWeek(project.id)]);
  const here = new Map<string, { place: string; items: { name: string; qty: number; unit: string }[] }>();
  for (const s of stock) {
    const h = holders.get(s.holderId);
    if (!h || h.projectId !== project.id || s.qty === 0) continue;
    if (!here.has(h.id)) here.set(h.id, { place: h.name, items: [] });
    here.get(h.id)!.items.push({ name: s.itemName, qty: s.qty, unit: s.unitName });
  }
  const sum = (k: "inQty" | "outQty" | "missing") => week.reduce((n, r) => n + r[k], 0);
  return (
    <>
      <PageHeader title={project.name} description="ما في مشروعك الآن، وحركة آخر 7 أيام." actions={<div className="flex flex-wrap gap-2"><WhatsAppButton size="sm" label="مشاركة واتساب" text={`📋 تقرير الأسبوع: ${project.name}\n⬇️ داخل: ${formatNumber(sum("inQty"))}\n⬆️ خارج: ${formatNumber(sum("outQty"))}\n⚠️ ناقص: ${formatNumber(sum("missing"))}`} /><ExportMenu section="project-week" extra={{ project: project.id }} /></div>} />
      {projects.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="المشاريع">
          {projects.map((x) => (
            <Link key={x.id} href={`/my-project?p=${x.id}`} role="tab" aria-selected={x.id === project.id} className={cn("inline-flex h-11 shrink-0 items-center rounded-full border px-4 font-medium", x.id === project.id ? "border-primary bg-primary text-primary-foreground" : "bg-card")}>
              {x.name}
            </Link>
          ))}
        </div>
      )}
      <section className="grid grid-cols-3 gap-2" aria-label="ملخص الأسبوع">
        {[["داخل", sum("inQty"), "text-success"], ["خارج", sum("outQty"), "text-info"], ["ناقص", sum("missing"), "text-danger"]].map(([l, v, c]) => (
          <div key={l as string} className="rounded-xl border bg-card p-3 text-center">
            <div className={cn("text-2xl font-bold tabular-nums", c as string)}>{formatNumber(v as number)}</div>
            <div className="text-sm text-muted-foreground">{l as string} هذا الأسبوع</div>
          </div>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-bold">الموجود في المشروع</h2>
        {here.size === 0 ? <p className="rounded-lg border bg-card p-4 text-muted-foreground">لا توجد مواد مسجلة في المشروع حالياً.</p> : (
          <ul className="space-y-2">
            {[...here.entries()].map(([hid, h]) => (
              <li key={hid} className="rounded-xl border bg-card p-3">
                <h3 className="font-bold">{h.place}</h3>
                <ul className="mt-1 divide-y">
                  {h.items.map((i, n) => <li key={`${i.name}-${n}`} className="flex justify-between gap-2 py-1.5"><span>{i.name}</span><span className="tabular-nums font-medium">{formatNumber(i.qty)} {i.unit}</span></li>)}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
