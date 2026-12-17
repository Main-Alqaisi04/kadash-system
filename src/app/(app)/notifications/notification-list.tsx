"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { categoryOf, NOTIF_CATEGORIES, TONE_CLASS } from "@/lib/notif-categories";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ResendNotification } from "../team/resend";
import { InlineActions, type InlineAct } from "./inline-actions";

export type NotifRow = { id: string; severity: string; category: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

/**
 * V3 R1-G: each notification is ONE card: what happened (title), about what / from whom (body), when. The category sets
 * the colour AND the icon AND the word. The whole card opens the exact thing. Filter: الكل / غير المقروء, then category.
 */
export function NotificationList({ rows, acts = {}, canResend, options }: { rows: NotifRow[]; acts?: Record<string, InlineAct>; canResend: boolean; options: { id: string; label: string }[] }) {
  const [cat, setCat] = useState<string>("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const base = unreadOnly ? rows.filter((r) => !r.read_at) : rows;
  const counts = new Map<string, number>();
  for (const r of base) counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
  const shown = cat === "all" ? base : base.filter((r) => r.category === cat);
  const chip = (on: boolean) => cn("inline-flex h-11 items-center gap-1.5 rounded-full border px-4 font-medium", on ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted");
  return (
    <div className="space-y-3">
      <div className="flex gap-2" role="radiogroup" aria-label="عرض الإشعارات">
        <button type="button" role="radio" aria-checked={!unreadOnly} onClick={() => setUnreadOnly(false)} className={chip(!unreadOnly)}>الكل ({rows.length})</button>
        <button type="button" role="radio" aria-checked={unreadOnly} onClick={() => setUnreadOnly(true)} className={chip(unreadOnly)}>غير المقروء ({rows.filter((r) => !r.read_at).length})</button>
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="فئة الإشعار">
        <button type="button" role="radio" aria-checked={cat === "all"} onClick={() => setCat("all")} className={chip(cat === "all")}>كل الفئات</button>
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
          const unread = !n.read_at;
          const inner = (
            <>
              <span className={cn("grid size-12 shrink-0 place-items-center rounded-xl border", TONE_CLASS[c.tone])} aria-hidden>
                <Icon className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className={cn("rounded-full border px-2 py-0.5 text-xs font-bold", TONE_CLASS[c.tone])}>{c.label}</span>
                  {n.severity === "urgent" && <span className="rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white">عاجل</span>}
                  {unread && <span className="size-2.5 rounded-full bg-primary" aria-label="غير مقروء" />}
                  <span className="ms-auto text-xs text-muted-foreground" suppressHydrationWarning>{formatRelative(n.created_at)}</span>
                </span>
                <span className={cn("mt-1 block text-base leading-snug", unread ? "font-bold" : "font-medium")}>{n.title}</span>
                {n.body && <span className="mt-0.5 block break-words text-sm text-muted-foreground">{n.body}</span>}
              </span>
              {n.link && <ChevronLeft className="size-5 shrink-0 self-center text-muted-foreground" aria-hidden />}
            </>
          );
          return (
            <li key={n.id} data-category={n.category} className={cn("rounded-xl border bg-card", unread ? "border-primary/40 shadow-card" : "opacity-80")}>
              {n.link ? (
                <Link href={n.link} className="flex min-h-16 items-start gap-3 p-3">{inner}</Link>
              ) : (
                <div className="flex min-h-16 items-start gap-3 p-3">{inner}</div>
              )}
              {acts[n.id] && <div className="px-3 pb-3"><InlineActions act={acts[n.id]} /></div>}
              {canResend && <div className="px-3 pb-3"><ResendNotification id={n.id} options={options} /></div>}
            </li>
          );
        })}
        {!shown.length && <li className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">لا إشعارات هنا.</li>}
      </ul>
    </div>
  );
}
