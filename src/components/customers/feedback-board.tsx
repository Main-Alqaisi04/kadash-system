"use client";

import { useState } from "react";
import { Download, Link2 } from "lucide-react";
import { StatusBadge, stripeClass } from "@/components/common/status-badge";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { linkFeedbackApartmentAction, markFeedbackReadAction } from "@/app/(app)/customers/actions";
import { selectClass } from "@/components/custody/line-picker";
import type { FeedbackRow } from "@/lib/data/customers";
import { downloadXlsx } from "@/lib/excel";
import { formatDateTime } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

const FACE = ["", "سيئ", "مقبول", "ممتاز"];

/** Ratings list: unread first look, details inside each card, link the apartment by hand, export to Excel. */
export function FeedbackBoard({ rows, apartments, canEdit, kind }: { rows: FeedbackRow[]; apartments: { id: string; label: string }[]; canEdit: boolean; kind: "apartment" | "maintenance" }) {
  const [pending, run] = useAction();
  const [linking, setLinking] = useState<FeedbackRow | null>(null);
  const [apt, setApt] = useState("");

  async function exportXlsx() {
    await downloadXlsx(kind === "apartment" ? "تقييمات-الشقق.xlsx" : "تقييمات-الصيانة.xlsx", [
      {
        name: "التقييمات",
        widths: [18, 16, 16, 12, 10, 12, 40, 30],
        rows: [
          ["التاريخ", "الاسم", "الهاتف", "المشروع", "الشقة", "راضٍ", "النقاط", "ملاحظات"],
          ...rows.map((r) => [formatDateTime(r.createdAt), r.name ?? "", r.phone ?? "", r.projectName ?? "", r.apartmentNo ?? "", r.satisfied ? "راضٍ" : "غير راضٍ", r.answers.map((a) => `${a.label}: ${FACE[a.score] ?? a.score}`).join(" | "), r.notes ?? ""]),
        ],
      },
    ]);
  }

  return (
    <div className="space-y-3">
      <Button variant="outline" onClick={exportXlsx} disabled={!rows.length}>
        <Download className="size-5" />
        تصدير Excel
      </Button>
      {!rows.length && <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">لا توجد تقييمات بعد.</p>}
      {rows.map((r) => (
        <details key={r.id} className={cn("rounded-lg border border-s-4 bg-card p-4 shadow-card", stripeClass[r.satisfied ? "success" : "danger"])} data-feedback={r.name ?? ""}>
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={r.satisfied ? "success" : "danger"}>{r.satisfied ? "راضٍ" : "غير راضٍ"}</StatusBadge>
              {!r.isRead && <StatusBadge tone="info">جديد</StatusBadge>}
              {r.matchStatus === "unmatched" && <StatusBadge tone="warning">شقة غير مطابقة</StatusBadge>}
              <b>{r.name}</b>
              <span className="text-muted-foreground">
                {r.projectName ?? "—"} · شقة {r.apartmentNo ?? "—"}
                {r.ticketNo ? ` · ${r.ticketNo}` : ""}
              </span>
            </span>
            <span className="text-sm text-muted-foreground" suppressHydrationWarning>
              {formatDateTime(r.createdAt)}
            </span>
          </summary>
          <div className="mt-3 space-y-2">
            <p dir="ltr" className="text-start text-sm text-muted-foreground">
              {r.phone}
            </p>
            {r.address && <p className="text-sm">العنوان: {r.address}</p>}
            {r.answers.length > 0 && (
              <ul className="divide-y rounded-md border">
                {r.answers.map((a) => (
                  <li key={a.label} className="flex justify-between px-3 py-2">
                    <span>{a.label}</span>
                    <b className={a.score === 1 ? "text-danger" : a.score === 3 ? "text-success" : ""}>{FACE[a.score]}</b>
                  </li>
                ))}
              </ul>
            )}
            {r.notes && <p className="rounded-md bg-muted p-3">{r.notes}</p>}
            <div className="flex flex-wrap gap-2">
              {!r.isRead && (
                <Button variant="outline" disabled={pending} onClick={() => run(() => markFeedbackReadAction([r.id]), "تم الاطلاع.")}>
                  تم الاطلاع
                </Button>
              )}
              {canEdit && r.matchStatus === "unmatched" && (
                <Button variant="outline" onClick={() => setLinking(r)}>
                  <Link2 className="size-5" />
                  ربط بالشقة
                </Button>
              )}
            </div>
          </div>
        </details>
      ))}
      {linking && (
        <FormSheet open onOpenChange={(o) => !o && setLinking(null)} title="ربط التقييم بالشقة" description={`كتب الزبون: ${linking.projectName ?? ""} · شقة ${linking.apartmentNo ?? ""}`} submitLabel="ربط" pending={pending} onSubmit={() => run(() => linkFeedbackApartmentAction(linking.id, apt), "تم الربط ✓", () => setLinking(null))}>
          <Field label="الشقة" required>
            <select className={selectClass} aria-label="الشقة" value={apt} onChange={(e) => setApt(e.target.value)}>
              <option value="">اختر…</option>
              {apartments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </Field>
        </FormSheet>
      )}
    </div>
  );
}
