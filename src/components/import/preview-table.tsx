"use client";

import { useMemo, useState } from "react";
import { StatusBadge, type StatusTone } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PreviewLevel = "ok" | "new" | "warning" | "error";

export type PreviewRow = {
  key: string;
  level: PreviewLevel;
  cells: React.ReactNode[];
  messages: string[];
};

const LEVEL_UI: Record<PreviewLevel, { tone: StatusTone; label: string; row: string }> = {
  ok: { tone: "success", label: "موجودة", row: "" },
  new: { tone: "info", label: "جديدة", row: "" },
  warning: { tone: "warning", label: "تنبيه", row: "bg-warning/8" },
  error: { tone: "danger", label: "خطأ", row: "bg-danger/8" },
};

type Filter = "all" | "error" | "warning" | "new";

/**
 * Import preview (DESIGN.md: preview first, errors in red, then confirm).
 * Desktop: a table; mobile: one card per row. Long lists are paged by 100 to keep the page fast.
 */
export function PreviewTable({
  columns,
  rows,
  labels,
}: {
  columns: string[];
  rows: PreviewRow[];
  labels?: Partial<Record<PreviewLevel, string>>;
}) {
  const [filter, setFilter] = useState<Filter>(rows.some((r) => r.level === "error") ? "error" : "all");
  const [limit, setLimit] = useState(100);
  const counts = useMemo(() => {
    const c = { all: rows.length, error: 0, warning: 0, new: 0 };
    for (const r of rows) if (r.level !== "ok") c[r.level]++;
    return c;
  }, [rows]);
  const shown = rows.filter((r) => filter === "all" || r.level === filter);
  const label = (l: PreviewLevel) => labels?.[l] ?? LEVEL_UI[l].label;

  const FILTERS: [Filter, string][] = [
    ["all", `الكل (${counts.all})`],
    ["error", `أخطاء (${counts.error})`],
    ["warning", `تنبيهات (${counts.warning})`],
    ["new", `${label("new")} (${counts.new})`],
  ];

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="عرض" className="flex flex-wrap gap-2">
        {FILTERS.map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={filter === k}
            onClick={() => {
              setFilter(k);
              setLimit(100);
            }}
            className={cn(
              "h-10 rounded-full border px-4 text-sm font-medium",
              filter === k ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted",
              k === "error" && counts.error > 0 && filter !== k && "border-danger/50 text-danger",
            )}
          >
            {l}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">لا توجد صفوف هنا.</p>
      ) : (
        <>
          <div className="hidden max-h-[60vh] overflow-auto rounded-lg border bg-card md:block">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-muted">
                <tr>
                  <th className="p-2 text-start font-medium">الحالة</th>
                  {columns.map((c) => (
                    <th key={c} className="p-2 text-start font-medium">
                      {c}
                    </th>
                  ))}
                  <th className="p-2 text-start font-medium">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.slice(0, limit).map((r) => (
                  <tr key={r.key} className={LEVEL_UI[r.level].row}>
                    <td className="p-2">
                      <StatusBadge tone={LEVEL_UI[r.level].tone}>{label(r.level)}</StatusBadge>
                    </td>
                    {r.cells.map((c, i) => (
                      <td key={i} className="p-2">
                        {c}
                      </td>
                    ))}
                    <td className={cn("p-2", r.level === "error" ? "text-danger" : "text-muted-foreground")}>{r.messages.join("، ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 md:hidden">
            {shown.slice(0, limit).map((r) => (
              <li key={r.key} className={cn("rounded-lg border bg-card p-3", LEVEL_UI[r.level].row)}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 font-medium">{r.cells[1] ?? r.cells[0]}</div>
                  <StatusBadge tone={LEVEL_UI[r.level].tone}>{label(r.level)}</StatusBadge>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                  {columns.map((c, i) =>
                    i === 1 ? null : (
                      <div key={c} className="flex gap-1">
                        <dt className="text-muted-foreground">{c}:</dt>
                        <dd>{r.cells[i]}</dd>
                      </div>
                    ),
                  )}
                </dl>
                {r.messages.length > 0 && (
                  <p className={cn("mt-2 text-sm", r.level === "error" ? "text-danger" : "text-muted-foreground")}>{r.messages.join("، ")}</p>
                )}
              </li>
            ))}
          </ul>
          {shown.length > limit && (
            <Button variant="outline" className="w-full" onClick={() => setLimit((l) => l + 200)}>
              عرض المزيد ({shown.length - limit} صف متبقٍ)
            </Button>
          )}
        </>
      )}
    </div>
  );
}
