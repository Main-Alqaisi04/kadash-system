import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ExportMenu } from "@/components/common/export-menu";
import { PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireScreen } from "@/lib/auth";
import { getItemHistory } from "@/lib/data/item-history";
import { listProjects } from "@/lib/data/projects";
import { getHolders, getItemIndex } from "@/lib/data/stock";
import { formatDateTime, formatNumber } from "@/lib/format";
import { CONDITION_UI, TRANSFER_TYPE_UI, transferStatus, type TransferType } from "@/lib/ui-labels";

export const metadata: Metadata = { title: "سجل المادة" };

/** One item's full story: who delivered what to whom, when, corrections; filters by person / project / date; Excel/PDF through «تنزيل». */
export default async function Page({ params, searchParams }: PageProps<"/items/[id]/history">) {
  await requireScreen("projects.items", "projects.tools", "warehouse.stock");
  const { id } = await params;
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const name = (await getItemIndex()).get(id)?.name;
  if (!name) notFound();
  const [events, projects, holders] = await Promise.all([getItemHistory(id, { person: one("person"), project: one("project"), from: one("from"), to: one("to") }), listProjects(), getHolders()]);
  const people = [...new Map([...holders.values()].filter((h) => h.userId || h.partyId).map((h) => [h.userId ?? h.partyId!, h.name])).entries()].sort((a, b) => a[1].localeCompare(b[1], "ar"));
  return (
    <>
      <PageHeader title={`سجل: ${name}`} description="كل حركة على هذه المادة من الأحدث." actions={<ExportMenu section="item-history" extra={{ item: id }} />} />
      <form action={`/items/${id}/history`} className="mb-3 flex flex-wrap items-end gap-2">
        <select name="person" defaultValue={one("person")} aria-label="الشخص" className="h-12 rounded-md border bg-transparent px-3 md:h-10">
          <option value="">كل الأشخاص</option>
          {people.map(([pid, n]) => (
            <option key={pid} value={pid}>{n}</option>
          ))}
        </select>
        <select name="project" defaultValue={one("project")} aria-label="المشروع" className="h-12 rounded-md border bg-transparent px-3 md:h-10">
          <option value="">كل المشاريع</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <input type="date" name="from" defaultValue={one("from")} aria-label="من تاريخ" className="h-12 rounded-md border bg-transparent px-3 md:h-10" dir="ltr" />
        <input type="date" name="to" defaultValue={one("to")} aria-label="إلى تاريخ" className="h-12 rounded-md border bg-transparent px-3 md:h-10" dir="ltr" />
        <button type="submit" className={buttonVariants()}>تصفية</button>
        <Link href={`/items/${id}/history`} className={buttonVariants({ variant: "ghost" })}>مسح</Link>
      </form>
      {!events.length ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">لا توجد حركات لهذه المادة.</p>
      ) : (
        <ul className="space-y-2">
          {events.map((e) => {
            const st = transferStatus(e.status);
            return (
              <li key={e.id}>
                <Link href={`/transfers/${e.transferId}`} className="block rounded-xl border bg-card p-3 hover:bg-muted/40">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                    <span>{TRANSFER_TYPE_UI[e.type as TransferType] ?? e.type} · {e.docNo}</span>
                    <span suppressHydrationWarning>{formatDateTime(e.at)}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-bold">
                    <span className="min-w-0 flex-1 break-words">{e.from}</span>
                    <ArrowLeft className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 break-words text-end">{e.to}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold">{formatNumber(e.qty)} {e.unit}</span>
                    <span className="text-sm text-muted-foreground">{CONDITION_UI[e.condition as keyof typeof CONDITION_UI]?.label ?? ""}</span>
                    <StatusBadge tone={st.tone} icon={st.icon}>{st.label}</StatusBadge>
                  </div>
                  {e.note && <p className="mt-1 text-sm text-muted-foreground">{e.note}</p>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
