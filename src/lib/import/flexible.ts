/**
 * V2 B5: flexible import. Any sheet with a header row can be read: the admin points at the columns (name, quantity,
 * and optionally unit, condition, total) and one holder for the whole file. The result is the same ParsedLayout the
 * fixed "إستلام عهدة" reader produces (one column = the chosen holder), so validation, preview, reconciliation against
 * the المجموع column and the reversible commit are shared. The fixed layout keeps working unchanged.
 */
import type { Grid, LayoutRow, ParsedLayout } from "./custody-layout";
import { cleanText, isBlank, normalizeName, parseQty } from "./normalize";

export const FLEX_COLUMN_ID = "flex:0";
export type FlexRole = "name" | "qty" | "unit" | "condition" | "total";
export type FlexMap = { headerRow: number; cols: Partial<Record<FlexRole, number>>; defaultUnit: string; defaultCondition: string };

export const FLEX_ROLES: { key: FlexRole; label: string; required: boolean }[] = [
  { key: "name", label: "اسم المادة", required: true },
  { key: "qty", label: "الكمية", required: true },
  { key: "unit", label: "الوحدة", required: false },
  { key: "condition", label: "الحالة (جديد/مستعمل)", required: false },
  { key: "total", label: "المجموع (للمطابقة)", required: false },
];

const HINTS: Record<FlexRole, string[]> = {
  name: ["الوصف", "المادة", "الصنف", "اسم", "البيان", "item", "name", "description"],
  qty: ["الكمية", "العدد", "كمية", "qty", "quantity", "الرصيد"],
  unit: ["الوحدة", "وحدة", "unit"],
  condition: ["الحالة", "حالة", "condition"],
  total: ["المجموع", "الاجمالي", "الإجمالي", "total", "sum"],
};

const cellText = (v: unknown) => cleanText(v);

/** Guess the header row (first row with 2+ text cells among the top 15) and a column for each role. */
export function guessMap(grid: Grid): FlexMap {
  let headerRow = 0;
  for (let r = 0; r < Math.min(15, grid.rows.length); r++) {
    const texts = (grid.rows[r] ?? []).filter((c) => !isBlank(c) && Number.isNaN(Number(c)));
    if (texts.length >= 2) { headerRow = r; break; }
  }
  const header = grid.rows[headerRow] ?? [];
  const cols: FlexMap["cols"] = {};
  for (const role of Object.keys(HINTS) as FlexRole[]) {
    const idx = header.findIndex((h, i) => !Object.values(cols).includes(i) && HINTS[role].some((k) => normalizeName(h).includes(normalizeName(k))));
    if (idx >= 0) cols[role] = idx;
  }
  return { headerRow, cols, defaultUnit: "", defaultCondition: "جديد" };
}

export function flexProblems(map: FlexMap): string[] {
  const p: string[] = [];
  if (map.cols.name == null) p.push("اختر عمود اسم المادة.");
  if (map.cols.qty == null) p.push("اختر عمود الكمية.");
  const used = Object.values(map.cols).filter((v) => v != null);
  if (new Set(used).size !== used.length) p.push("لا تستعمل العمود نفسه لأكثر من دور.");
  return p;
}

/** Rows below the header become one layout row each; the chosen holder is mapped in the usual column step. */
export function buildFlexLayout(grid: Grid, sheetIndex: number, map: FlexMap, label: string): ParsedLayout {
  const rows: LayoutRow[] = [];
  const { name, qty, unit, condition, total } = map.cols;
  for (let r = map.headerRow + 1; r < grid.rows.length; r++) {
    const row = grid.rows[r] ?? [];
    const nm = cellText(row[name!]);
    if (!nm) continue;
    const q = parseQty(row[qty!]);
    const t = total != null && !isBlank(row[total]) ? parseQty(row[total]) : null;
    rows.push({
      sheet: grid.name,
      sheetIndex,
      rowNo: r + 1,
      number: String(rows.length + 1),
      name: nm,
      cells: [{ columnId: FLEX_COLUMN_ID, qty: q, unitRaw: (unit != null ? cellText(row[unit]) : "") || map.defaultUnit, conditionRaw: (condition != null ? cellText(row[condition]) : "") || map.defaultCondition }],
      total: t != null && !Number.isNaN(t) ? t : null,
      totalOk: t == null || Number.isNaN(t) || Math.abs(q - t) < 1e-6,
    });
  }
  return {
    date: null,
    columns: [{ id: FLEX_COLUMN_ID, sheet: grid.name, sheetIndex, holderType: "warehouse", label, projectName: null, persons: [] }],
    rows,
    problems: rows.length ? [] : ["لم يُعثر على صفوف تحت صف العناوين."],
  };
}
