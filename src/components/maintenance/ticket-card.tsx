import Link from "next/link";
import { StatusBadge, stripeClass } from "@/components/common/status-badge";
import type { TicketRow } from "@/lib/data/maintenance";
import { formatRelative } from "@/lib/format";
import { TICKET_STATUS_UI } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";

/** One ticket in the inbox: status, late (red), unmatched apartment, source. */
export function TicketCard({ t, href }: { t: TicketRow; href?: string }) {
  const ui = TICKET_STATUS_UI[t.status];
  const tone = t.late ? "danger" : ui.tone;
  return (
    <Link href={href ?? `/maintenance/${t.id}`} className={cn("block rounded-lg border border-s-4 bg-card p-4 shadow-card hover:bg-muted/40", stripeClass[tone])} data-ticket={t.ticketNo}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <StatusBadge tone={ui.tone}>{ui.label}</StatusBadge>
          {t.late && <StatusBadge tone="danger">متأخر</StatusBadge>}
          {t.priority === "urgent" && <StatusBadge tone="danger">عاجل</StatusBadge>}
          {t.outside ? <StatusBadge tone="neutral">خارج المشاريع</StatusBadge> : t.matchStatus === "unmatched" && <StatusBadge tone="warning">شقة غير مطابقة</StatusBadge>}
          <StatusBadge tone="neutral">{t.source === "portal" ? "من الزبون" : "داخلي"}</StatusBadge>
        </div>
        <span className="text-sm text-muted-foreground" suppressHydrationWarning>
          {t.ticketNo} · {formatRelative(t.createdAt)}
        </span>
      </div>
      <h3 className="mt-2 text-lg font-bold">
        {t.problemType} · {t.projectName ?? "—"}
        {t.apartmentNo ? ` · شقة ${t.apartmentNo}` : ""}
      </h3>
      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{t.description}</p>
      {t.assigneeName && <p className="mt-1 text-sm">الفني: {t.assigneeName}</p>}
    </Link>
  );
}
