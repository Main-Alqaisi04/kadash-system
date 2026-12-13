// Runs the opening-balance parser on a custody workbook and prints counts only (no names).
// Usage: node scripts/check-custody-file.mjs [data/custody_sample.xlsx]
import "./lib/ts-hooks.mjs";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";

const { parseCustodyWorkbook } = await import("../src/lib/import/custody-layout.ts");
const { validateLayout } = await import("../src/lib/import/validate.ts");
const { normalizeName } = await import("../src/lib/import/normalize.ts");

const file = process.argv[2] ?? "data/custody_sample.xlsx";
const wb = XLSX.read(readFileSync(file), { type: "buffer" });
export const grids = wb.SheetNames.map((name) => ({
  name,
  rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true }),
}));
const layout = parseCustodyWorkbook(grids);
const units = [
  { id: "1", name: "حبة", aliases: ["بالحبة"], allow_decimal: false },
  { id: "2", name: "زوج", aliases: [], allow_decimal: false },
  { id: "3", name: "متر", aliases: [], allow_decimal: true },
  { id: "4", name: "لوح", aliases: [], allow_decimal: false },
];
const mapping = Object.fromEntries(layout.columns.map((c) => [c.id, { kind: "user", ref: c.id, projectId: null }]));
const v = validateLayout(layout, units, [], mapping, {});
const cells = layout.rows.flatMap((r) => r.cells);
const result = {
  sheets: grids.length,
  date: layout.date,
  columns: layout.columns.length,
  columnsByType: layout.columns.reduce((a, c) => ((a[c.holderType] = (a[c.holderType] ?? 0) + 1), a), {}),
  twoNameColumns: layout.columns.filter((c) => c.persons.length > 1).length,
  itemRows: layout.rows.length,
  distinctItems: new Set(layout.rows.map((r) => normalizeName(r.name))).size,
  nonZeroQty: cells.filter((c) => c.qty !== 0).length,
  zeroQtyWithUnit: cells.filter((c) => c.qty === 0).length,
  fractional: cells.filter((c) => !Number.isInteger(c.qty)).length,
  unknownUnits: v.unknownUnits.map((u) => `${u.raw} (${u.count})`),
  errorLines: v.lines.filter((l) => l.level === "error").map((l) => `${l.sheet} row ${l.rowNo}: ${l.messages.join("، ")}`).filter((m) => !m.includes("وحدة غير معروفة")),
  totalsMismatch: v.totals.totalMismatches,
  problems: layout.problems,
};
console.log(JSON.stringify(result, null, 2));
