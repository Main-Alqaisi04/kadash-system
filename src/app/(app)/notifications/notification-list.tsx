"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/common/status-badge";
import { categoryOf, NOTIF_CATEGORIES, TONE_CLASS } from "@/lib/notif-categories";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ResendNotification } from "../team/resend";

export type NotifRow = { id: string; severity: string; category: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

/** الإشعارات with a category filter; each row has its category icon and colour. */
export function NotificationList({ rows, canResend, options }: { rows: NotifRow[]; canResend: boolean; options: { id: string; label: string }[] }) {
  const [cat, setCat] = useState<string>("all");
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
  const shown = cat === "all" ? rows : rows.filter((r) => r.category === cat);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="فئة الإشعار">
        <button type="button" role="radio" aria-checked={cat === "all"} onClick={() => setCat("all")} className={cn("h-11 rounded-full border px-4 font-medium", cat === "all" ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}>
          الكل ({rows.length})
        </button>
        {NOTIF_CATEGORIES.filter((c) => counts.get(c.key)).map((c) => {
          const Icon = c.icon;
          return (
            <button key={c.key} type="button" role="radio" aria-checked={cat === c.key} onClick={() => setCat(c.key)} className={cn("inline-flex h-11 items-center gap-1.5 rounded-full border px-4 font-medium", cat === c.key ? TONE_CLASS[c.tone] : "hover:bg-muted")}>
              <Icon className="size-4" />
              {c.label} ({counts.get(c.key)})
            </button>
          );
        })}
      </div>
      <ul className="space-y-2">
        {shown.map((n) => {
          const c = categoryOf(n.category);
          const Icon = c.icon;
          return (
            <li key={n.id} data-category={n.category} className={cn("rounded-lg border bg-card p-3", n.read_at && "opacity-70")}>
              <div className="flex items-center justify-between gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-medium", TONE_CLASS[c.tone])}>
                  <Icon className="size-4" />
                  {c.label}
                </span>
                <span className="flex items-center gap-2">
                  <StatusBadge tone={n.severity === "urgent" ? "danger" : "info"}>{n.severity === "urgent" ? "عاجل" : "جديد"}</StatusBadge>
                  <span className="text-sm text-muted-foreground" suppressHydrationWarning>{formatRelative(n.created_at)}</span>
                </span>
              </div>
              <p className="mt-2 font-bold">{n.title}</p>
              {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
              {n.link && <Link href={n.link} className="mt-1 inline-block text-primary underline">فتح</Link>}
              {canResend && <div className="mt-2"><ResendNotification id={n.id} options={options} /></div>}
            </li>
          );
        })}
        {!shown.length && <li className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">لا إشعارات في هذه الفئة.</li>}
      </ul>
    </div>
  );
}
