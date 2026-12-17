"use client";

import { useState } from "react";
import { MapPin, Phone } from "lucide-react";
import { StatusBadge, stripeClass } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { setDesignStatusAction } from "@/app/(app)/customers/actions";
import type { DesignRow, DesignStatus } from "@/lib/data/design";
import { formatDateTime } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

const UI: Record<DesignStatus, { label: string; tone: "info" | "warning" | "success" }> = {
  new: { label: "جديد", tone: "info" },
  in_progress: { label: "قيد التنفيذ", tone: "warning" },
  done: { label: "تم", tone: "success" },
};
const NEXT: Record<DesignStatus, { to: DesignStatus; label: string; ok: string } | null> = {
  new: { to: "in_progress", label: "بدء العمل", ok: "الطلب قيد التنفيذ ✓" },
  in_progress: { to: "done", label: "تم الإنجاز", ok: "تم إنجاز الطلب ✓" },
  done: null,
};

export function DesignBoard({ rows }: { rows: DesignRow[] }) {
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <Card key={r.id} r={r} />
      ))}
    </div>
  );
}

function Card({ r }: { r: DesignRow }) {
  const [notes, setNotes] = useState(r.notes ?? "");
  const [pending, run] = useAction();
  const ui = UI[r.status];
  const next = NEXT[r.status];
  return (
    <article className={cn("space-y-3 rounded-lg border border-s-4 bg-card p-4 shadow-card", stripeClass[ui.tone])} data-design={r.requestNo}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={ui.tone}>{ui.label}</StatusBadge>
          {r.outside && <StatusBadge tone="neutral">خارج المشاريع</StatusBadge>}
          <b>{r.name}</b>
        </span>
        <span className="text-sm text-muted-foreground" suppressHydrationWarning>{r.requestNo} · {formatDateTime(r.createdAt)}</span>
      </div>
      <p className="font-medium">
        {r.outside ? r.other : r.projectName}
        {r.apartmentNo ? ` · شقة ${r.apartmentNo}` : ""}
        {r.area ? ` · ${r.area} م²` : ""}
      </p>
      <p className="whitespace-pre-line">{r.description}</p>
      {r.photos.length > 0 && (
        <div className="flex gap-2 overflow-x-auto">
          {r.photos.map((p) => (
            <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumbUrl} alt="صورة الطلب" className="size-20 rounded-md border object-cover" />
            </a>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <a href={`tel:${r.phone}`} className="inline-flex h-12 items-center gap-2 rounded-md border px-4 font-medium hover:bg-muted"><Phone className="size-5" /><span dir="ltr">{r.phone}</span></a>
        {r.locationUrl && <a href={r.locationUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-md border px-4 font-medium hover:bg-muted"><MapPin className="size-5" />الموقع</a>}
      </div>
      {r.status !== "done" && (
        <>
          <Textarea rows={2} aria-label="ملاحظة" placeholder="ملاحظة (اختياري)" value={notes} onChange={(e) => setNotes(e.target.value)} />
          {next && (
            <Button variant="success" disabled={pending} onClick={() => run(() => setDesignStatusAction(r.id, next.to, notes), next.ok)} className="max-md:w-full">
              {next.label}
            </Button>
          )}
        </>
      )}
      {r.status === "done" && r.notes && <p className="rounded-md bg-muted p-3 text-sm">{r.notes}</p>}
    </article>
  );
}
