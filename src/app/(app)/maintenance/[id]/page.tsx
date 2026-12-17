import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { JobCard } from "@/components/maintenance/job-card";
import { TicketActions } from "@/components/maintenance/ticket-actions";
import { buttonVariants } from "@/components/ui/button";
import { requireScreen } from "@/lib/auth";
import { getTicket, myMaterialOptions, type TicketPhoto } from "@/lib/data/maintenance";
import { getRequestTargets } from "@/lib/data/waste";
import { formatDateTime } from "@/lib/format";
import { TICKET_STATUS_UI } from "@/lib/ui-labels";

export const metadata: Metadata = { title: "تفاصيل التذكرة" };

function Gallery({ title, items }: { title: string; items: TicketPhoto[] }) {
  if (!items.length) return null;
  return (
      <div>
        <h3 className="mb-2 font-bold">{title}</h3>
        <div className="grid grid-cols-3 gap-2">
          {items.map((p) => (
            <a key={p.id} href={p.url} target="_blank" rel="noopener">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumbUrl} loading="lazy" alt={title} className="aspect-square w-full rounded-md border object-cover" />
            </a>
          ))}
        </div>
      </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-end font-medium">{children}</dd>
    </div>
  );
}

export default async function Page({ params, searchParams }: PageProps<"/maintenance/[id]">) {
  const user = await requireScreen("maintenance.inbox", "maintenance.jobs", "tasks.mine");
  const { id } = await params;
  const sp = await searchParams;
  const data = await getTicket(id);
  if (!data) notFound();
  const { ticket: t, photos, events } = data;
  const canManage = user.isAdmin || user.permissions.has("maintenance.edit");
  const mine = t.assignedTo === user.id && (t.status === "assigned" || t.status === "in_progress");
  const [apartments, options] = await Promise.all([
    canManage && t.matchStatus === "unmatched" ? getRequestTargets().then((r) => r.filter((x) => x.scope === "apartment").map((x) => ({ id: x.id, label: x.label }))) : Promise.resolve([]),
    mine ? myMaterialOptions(user.id) : Promise.resolve([]),
  ]);
  const ui = TICKET_STATUS_UI[t.status];
  const shot = (kind: string) => photos.filter((p) => p.kind === kind);
  return (
    <>
      <PageHeader title={`تذكرة ${t.ticketNo}`} description={t.problemType} actions={<Link href="/maintenance" className={buttonVariants({ variant: "outline" })}>كل التذاكر</Link>} />
      <LiveRefresh tables={["maintenance_tickets"]} />
      <div className="mx-auto max-w-2xl space-y-4">
        <section className="rounded-lg border bg-card p-4">
          <div className="mb-2 flex flex-wrap gap-2">
            <StatusBadge tone={ui.tone}>{ui.label}</StatusBadge>
            {t.late && <StatusBadge tone="danger">متأخر</StatusBadge>}
            {t.outside ? <StatusBadge tone="neutral">خارج المشاريع</StatusBadge> : t.matchStatus === "unmatched" && <StatusBadge tone="warning">شقة غير مطابقة</StatusBadge>}
            <StatusBadge tone="neutral">{t.source === "portal" ? "من الزبون" : "داخلي"}</StatusBadge>
          </div>
          <dl className="divide-y">
            <Row label="الزبون / مقدم الطلب">{t.requesterName ?? "—"}</Row>
            {t.requesterPhone && canManage && (
              <Row label="الهاتف">
                <span dir="ltr">{t.requesterPhone}</span>
              </Row>
            )}
            <Row label="المشروع">{t.projectName ?? "—"}</Row>
            <Row label="الشقة">{t.apartmentNo ?? "—"}</Row>
            {t.address && <Row label={t.outside ? "اسم المشروع / العنوان" : "العنوان التقريبي"}>{t.address}</Row>}
            {t.locationUrl && (
              <Row label="الموقع">
                <a href={t.locationUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-primary underline"><MapPin className="size-4" />افتح في الخرائط</a>
              </Row>
            )}
            <Row label="وقت الطلب">{formatDateTime(t.createdAt)}</Row>
            {t.dueAt && <Row label="الاستجابة المستهدفة">{formatDateTime(t.dueAt)}</Row>}
            {t.assigneeName && <Row label="الفني">{t.assigneeName}</Row>}
            {t.managerNotes && <Row label="تعليمات المدير">{t.managerNotes}</Row>}
          </dl>
          <p className="mt-3">{t.description}</p>
          {t.workSummary && <p className="mt-3 rounded-md bg-success/10 p-3">ما أُنجز: {t.workSummary}</p>}
        </section>

        <TicketActions id={t.id} ticketNo={t.ticketNo} status={t.status} unmatched={t.matchStatus === "unmatched" && !t.outside} customerName={t.requesterName} phone={t.requesterPhone} feedbackToken={t.feedbackToken} canManage={canManage} apartments={apartments} autoAssign={sp.assign === "1"} />

        {mine && <JobCard ticket={t} before={shot("before").length} after={shot("after").length} options={options} />}

        <section className="space-y-3">
          <Gallery title="صور الزبون" items={shot("customer")} />
          <Gallery title="قبل" items={shot("before")} />
          <Gallery title="بعد" items={shot("after")} />
        </section>

        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-2 font-bold">السجل</h2>
          <ol className="space-y-2 text-sm">
            {events.map((e) => (
              <li key={e.id} className="flex justify-between gap-3">
                <span>
                  {e.note ?? e.event}
                  {e.actor ? ` · ${e.actor}` : ""}
                </span>
                <span className="shrink-0 text-muted-foreground" suppressHydrationWarning>
                  {formatDateTime(e.createdAt)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
