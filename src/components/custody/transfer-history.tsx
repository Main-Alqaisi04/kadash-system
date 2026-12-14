import { StatusBadge, type StatusTone } from "@/components/common/status-badge";
import type { RecentTransfer } from "@/lib/data/transfers";
import { buttonVariants } from "@/components/ui/button";
import { formatDateTime, formatNumber } from "@/lib/format";
import { CONDITION_UI, TRANSFER_TYPE_UI } from "@/lib/ui-labels";
import { Printer } from "lucide-react";
import { WhatsAppButton } from "@/components/common/whatsapp-button";

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  pending: { label: "بانتظار التأكيد", tone: "warning" },
  confirmed: { label: "مؤكد", tone: "success" },
  partial: { label: "استلام جزئي", tone: "danger" },
  rejected: { label: "مرفوض", tone: "danger" },
  cancelled: { label: "ملغى", tone: "neutral" },
  closed: { label: "مغلق", tone: "neutral" },
};

/** A short list of recent transfers: document, parties, lines, status, receipt. Server component. */
export function TransferHistory({ rows, empty }: { rows: RecentTransfer[]; empty: string }) {
  if (!rows.length) return <p className="rounded-md border border-dashed p-6 text-center text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const st = STATUS[r.status] ?? STATUS.pending;
        return (
          <li key={r.id} className="rounded-lg border bg-card p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">
                {r.docNo} <span className="font-normal text-muted-foreground">· {TRANSFER_TYPE_UI[r.type]}</span>
              </p>
              <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {(r.from ?? r.source ?? "—") + " ← " + (r.to ?? "—")}
              {r.at ? ` · ${formatDateTime(r.at)}` : ""}
            </p>
            <ul className="mt-2 text-sm">
              {r.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3 py-0.5">
                  <span className="truncate">{l.name}</span>
                  <span className="shrink-0">
                    {formatNumber(l.received ?? l.qty)} {l.unit} · {CONDITION_UI[l.condition].label}
                  </span>
                </li>
              ))}
            </ul>
            {["confirmed", "partial", "closed"].includes(r.status) && (
              <div className="mt-2 flex flex-wrap gap-2">
              <a href={`/api/pdf/custody?transfer=${r.id}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Printer className="size-4" />
                الإيصال
              </a>
              <WhatsAppButton size="sm" label="إرسال الإيصال عبر واتساب" text={`إيصال ${r.docNo} (${TRANSFER_TYPE_UI[r.type]})\n${(r.from ?? r.source ?? "—") + " ← " + (r.to ?? "—")}\n` + r.lines.map((l) => `- ${l.name}: ${formatNumber(l.received ?? l.qty)} ${l.unit}`).join("\n")} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
