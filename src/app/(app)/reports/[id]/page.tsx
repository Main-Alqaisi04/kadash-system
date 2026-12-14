import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer } from "lucide-react";
import { PageHeader } from "@/components/common/states";
import { WhatsAppButton } from "@/components/common/whatsapp-button";
import { StatusBadge } from "@/components/common/status-badge";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { IncidentActions } from "@/components/reports/incident-actions";
import { buttonVariants } from "@/components/ui/button";
import { requireScreen } from "@/lib/auth";
import { getHolders } from "@/lib/data/stock";
import { getIncident } from "@/lib/data/waste";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { INCIDENT_KIND_UI, INCIDENT_STATUS_UI, RESOLUTION_UI } from "@/lib/ui-labels";

export const metadata: Metadata = { title: "تفاصيل البلاغ" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-end font-medium">{children}</dd>
    </div>
  );
}

export default async function Page({ params }: PageProps<"/reports/[id]">) {
  const user = await requireScreen("reports.list", "reports.new");
  const { id } = await params;
  const r = await getIncident(id);
  if (!r) notFound();
  // who may close it: the admin, or someone with reports.approve who sees it (the database decides; this only hides the button)
  const canClose = user.isAdmin || user.permissions.has("reports.approve");
  const holders = canClose && (r.kind === "damaged" || r.kind === "lost") ? [...(await getHolders()).values()].filter((h) => h.kind !== "loss" && h.kind !== "party").map((h) => ({ id: h.id, label: `${h.name}${h.projectName ? ` · ${h.projectName}` : ""} (${h.roleName})` })) : [];
  const k = INCIDENT_KIND_UI[r.kind];
  return (
    <>
      <PageHeader title={`بلاغ ${r.docNo}`} description={k.label} actions={<div className="flex flex-wrap gap-2"><WhatsAppButton label="واتساب" text={`بلاغ ${r.docNo} - ${k.label}`} /><Link href="/reports" className={buttonVariants({ variant: "outline" })}>كل البلاغات</Link></div>} />
      <LiveRefresh tables={["incidents"]} />
      <div className="mx-auto max-w-2xl space-y-4">
        <section className="rounded-lg border bg-card p-4">
          <div className="mb-2 flex flex-wrap gap-2">
            <StatusBadge tone={k.tone}>{k.label}</StatusBadge>
            <StatusBadge tone={INCIDENT_STATUS_UI[r.status].tone}>{INCIDENT_STATUS_UI[r.status].label}</StatusBadge>
          </div>
          <dl className="divide-y">
            {r.itemName && <Row label="المادة">{r.itemName}</Row>}
            {r.qty != null && (
              <Row label="الكمية">
                {formatNumber(r.qty)} {r.unitName}
              </Row>
            )}
            {(r.shape || r.size) && <Row label="الشكل / الحجم">{[r.shape, r.size].filter(Boolean).join(" · ")}</Row>}
            <Row label="تاريخ الحادثة">{formatDate(r.occurredOn)}</Row>
            <Row label="المُبلِّغ">{r.reporterName ?? "—"}</Row>
            <Row label="وقت البلاغ">{formatDateTime(r.createdAt)}</Row>
            {r.reason && <Row label="السبب">{r.reason}</Row>}
            {r.comment && <Row label="ملاحظات">{r.comment}</Row>}
            {r.transferId && <Row label="التسليم المرتبط">{r.transferDocNo}</Row>}
          </dl>
          {r.photoUrl && (
            <a href={r.photoUrl} target="_blank" rel="noopener">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.photoUrl} alt="صورة البلاغ" className="mt-3 max-h-80 w-full rounded-md border object-contain" />
            </a>
          )}
          {r.transferId && (
            <a href={`/api/pdf/custody?transfer=${r.transferId}`} target="_blank" rel="noopener" className={`${buttonVariants({ variant: "outline" })} mt-3`}>
              <Printer className="size-5" />
              إيصال التسليم
            </a>
          )}
        </section>
        {r.status === "closed" ? (
          <section className="rounded-lg border border-success/40 bg-success/5 p-4">
            <h2 className="font-bold">أُغلق البلاغ</h2>
            <p className="mt-1">{RESOLUTION_UI[r.resolution ?? ""] ?? r.resolution}</p>
            {r.resolutionNote && <p className="mt-1 text-muted-foreground">{r.resolutionNote}</p>}
          </section>
        ) : canClose ? (
          <IncidentActions id={r.id} kind={r.kind} status={r.status} holders={holders} />
        ) : (
          <p className="text-sm text-muted-foreground">يتابع المدير أو الأدمن هذا البلاغ ويغلقه.</p>
        )}
      </div>
    </>
  );
}
