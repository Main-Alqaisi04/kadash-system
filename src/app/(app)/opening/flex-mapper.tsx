"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/custody/line-picker";
import type { Grid, ParsedLayout } from "@/lib/import/custody-layout";
import { buildFlexLayout, FLEX_ROLES, flexProblems, guessMap, type FlexMap, type FlexRole } from "@/lib/import/flexible";

/** استيراد مرن: choose the sheet, the header row and which column is what; one holder for the whole file is picked next. */
export function FlexMapper({ grids, fileName, onBuild, onCancel }: { grids: Grid[]; fileName: string; onBuild: (layout: ParsedLayout) => void; onCancel: () => void }) {
  const [sheet, setSheet] = useState(0);
  const grid = grids[sheet];
  const [maps, setMaps] = useState<Record<number, FlexMap>>({});
  const map = maps[sheet] ?? guessMap(grid);
  const set = (p: Partial<FlexMap>) => setMaps((m) => ({ ...m, [sheet]: { ...map, ...p } }));
  const header = grid.rows[map.headerRow] ?? [];
  const width = Math.max(header.length, ...grid.rows.slice(0, 20).map((r) => r.length));
  const colLabel = (i: number) => `${i + 1}${String(header[i] ?? "").trim() ? ` — ${String(header[i]).trim()}` : ""}`;
  const problems = useMemo(() => flexProblems(map), [map]);
  const setCol = (role: FlexRole, v: string) => set({ cols: { ...map.cols, [role]: v === "" ? undefined : Number(v) } });
  const preview = grid.rows.slice(map.headerRow + 1, map.headerRow + 6);

  return (
    <div className="space-y-4 rounded-lg border bg-card p-4" data-testid="flex-mapper">
      <p className="font-bold">استيراد مرن للملف «{fileName}»</p>
      <p className="text-sm text-muted-foreground">الملف لا يتبع الشكل الثابت. اختر الورقة وصف العناوين ثم حدّد العمود لكل بيان.</p>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1">
          <span className="text-sm text-muted-foreground">الورقة</span>
          <select className={selectClass} aria-label="الورقة" value={sheet} onChange={(e) => setSheet(Number(e.target.value))}>
            {grids.map((g, i) => (
              <option key={i} value={i}>{g.name}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-sm text-muted-foreground">رقم صف العناوين</span>
          <Input type="number" min={1} aria-label="رقم صف العناوين" value={map.headerRow + 1} onChange={(e) => set({ headerRow: Math.max(0, Number(e.target.value) - 1) })} />
        </label>
        {FLEX_ROLES.map((r) => (
          <label key={r.key} className="space-y-1">
            <span className="text-sm text-muted-foreground">{r.label}{r.required ? " *" : ""}</span>
            <select className={selectClass} aria-label={r.label} value={map.cols[r.key] ?? ""} onChange={(e) => setCol(r.key, e.target.value)}>
              <option value="">{r.required ? "اختر العمود…" : "بدون"}</option>
              {Array.from({ length: width }, (_, i) => (
                <option key={i} value={i}>{colLabel(i)}</option>
              ))}
            </select>
          </label>
        ))}
        {map.cols.unit == null && (
          <label className="space-y-1">
            <span className="text-sm text-muted-foreground">وحدة لكل الصفوف (لا يوجد عمود وحدة)</span>
            <Input aria-label="وحدة لكل الصفوف" placeholder="حبة" value={map.defaultUnit} onChange={(e) => set({ defaultUnit: e.target.value })} />
          </label>
        )}
        {map.cols.condition == null && (
          <label className="space-y-1">
            <span className="text-sm text-muted-foreground">حالة لكل الصفوف</span>
            <select className={selectClass} aria-label="حالة لكل الصفوف" value={map.defaultCondition} onChange={(e) => set({ defaultCondition: e.target.value })}>
              <option value="جديد">جديد</option>
              <option value="مستعمل">مستعمل</option>
            </select>
          </label>
        )}
      </div>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/60">
            <tr>{Array.from({ length: width }, (_, i) => <th key={i} className="p-2 text-start font-medium">{colLabel(i)}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {preview.map((r, ri) => (
              <tr key={ri}>{Array.from({ length: width }, (_, i) => <td key={i} className="p-2">{String(r[i] ?? "")}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {problems.map((p) => (
        <p key={p} className="text-sm text-danger">{p}</p>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button disabled={problems.length > 0} onClick={() => onBuild(buildFlexLayout(grid, sheet, map, `ملف كامل (${grid.name})`))}>
          متابعة إلى المعاينة
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          إلغاء
        </Button>
      </div>
    </div>
  );
}
