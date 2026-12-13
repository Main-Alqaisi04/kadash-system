/**
 * Validation of a parsed custody workbook against the database (units, items) and the
 * column mapping chosen on screen. Produces the preview lines and the import_opening payload.
 */
import { holderKey, type HolderChoice, type ParsedLayout } from "./custody-layout";
import { CONDITION_LABEL, normalizeName, parseCondition, type Condition } from "./normalize";
import { resolveUnit, unknownUnitKey, type UnitRow } from "./units";

export type UnitDecision = { mode: "map"; target: string } | { mode: "new"; name: string; allowDecimal: boolean };

export type ExistingItem = { normalizedName: string; unitName: string };

export type PreviewLine = {
  key: string;
  sheet: string;
  rowNo: number;
  number: string;
  name: string;
  columnId: string;
  qty: number;
  unitRaw: string;
  /** the unit the item is stored in */
  unitName: string | null;
  condition: Condition | null;
  conditionRaw: string;
  itemState: "existing" | "new";
  level: "ok" | "warning" | "error";
  /** quantity 0: shown as a warning, not imported */
  skipped: boolean;
  messages: string[];
};

export type UnknownUnit = { key: string; raw: string; count: number };

export type Validation = {
  lines: PreviewLine[];
  unknownUnits: UnknownUnit[];
  totals: {
    items: number;
    newItems: number;
    holders: number;
    lines: number;
    errors: number;
    warnings: number;
    totalMismatches: number;
  };
};

/** The units the file will see: database units plus the ones the admin decided to create. */
export function effectiveUnits(units: UnitRow[], decisions: Record<string, UnitDecision>): UnitRow[] {
  const extra: UnitRow[] = [];
  for (const [key, d] of Object.entries(decisions)) {
    if (d.mode === "new" && d.name.trim() && !units.some((u) => normalizeName(u.name) === normalizeName(d.name))) {
      extra.push({ id: `new:${key}`, name: d.name.trim(), aliases: [], allow_decimal: d.allowDecimal });
    }
  }
  return [...units, ...extra];
}

function decidedUnit(raw: string, units: UnitRow[], decisions: Record<string, UnitDecision>): UnitRow | null | undefined {
  const direct = resolveUnit(raw, units);
  if (direct !== undefined) return direct;
  const d = decisions[unknownUnitKey(raw)];
  if (!d) return undefined;
  const target = d.mode === "map" ? d.target : d.name.trim();
  return units.find((u) => u.name === target) ?? undefined;
}

export function validateLayout(
  layout: ParsedLayout,
  units: UnitRow[],
  items: ExistingItem[],
  mapping: Record<string, HolderChoice | null>,
  decisions: Record<string, UnitDecision>,
): Validation {
  const all = effectiveUnits(units, decisions);
  const byName = new Map(items.map((i) => [i.normalizedName, i]));
  const canonical = new Map<string, string>(); // item → unit name used for it
  const unknown = new Map<string, UnknownUnit>();
  const lines: PreviewLine[] = [];

  for (const row of layout.rows) {
    const nname = normalizeName(row.name);
    for (const cell of row.cells) {
      const messages: string[] = [];
      let level: PreviewLine["level"] = "ok";
      const fail = (m: string) => {
        messages.push(m);
        level = "error";
      };
      const warn = (m: string) => {
        messages.push(m);
        if (level === "ok") level = "warning";
      };

      const skipped = cell.qty === 0;
      const unit = decidedUnit(cell.unitRaw, all, decisions);
      // listed until the database knows it, even after a decision, so the decision reaches the payload
      if (resolveUnit(cell.unitRaw, units) === undefined) {
        const k = unknownUnitKey(cell.unitRaw);
        const u = unknown.get(k) ?? { key: k, raw: cell.unitRaw, count: 0 };
        u.count++;
        unknown.set(k, u);
      }
      const condition = parseCondition(cell.conditionRaw);

      const existing = byName.get(nname);
      let unitName: string | null = unit ? unit.name : null;
      if (unit) {
        const first = existing?.unitName ?? canonical.get(nname);
        if (!first) canonical.set(nname, unit.name);
        else if (first !== unit.name) {
          warn(`الوحدة "${unit.name}" تختلف عن وحدة المادة "${first}"، تُعتمد "${first}"`);
          unitName = first;
        }
      }

      if (skipped) {
        warn("الكمية صفر والوحدة مكتوبة: لا يُستورد");
      } else {
        if (Number.isNaN(cell.qty)) fail("الكمية ليست رقماً");
        else if (cell.qty < 0) fail("الكمية سالبة");
        if (unit === null) fail("الوحدة فارغة");
        else if (unit === undefined) fail(`وحدة غير معروفة: "${cell.unitRaw}"`);
        if (condition === null) fail("الحالة فارغة");
        else if (condition === undefined) fail(`حالة غير معروفة: "${cell.conditionRaw}"`);
        const stored = unitName ? all.find((u) => u.name === unitName) : undefined;
        if (stored && !Number.isNaN(cell.qty) && !stored.allow_decimal && !Number.isInteger(cell.qty)) {
          fail(`كمية بكسور (${cell.qty}) والوحدة "${stored.name}" لا تقبل الكسور`);
        }
        if (!mapping[cell.columnId]) fail("العمود غير مربوط بحائز");
      }

      lines.push({
        key: `${row.sheetIndex}:${row.rowNo}:${cell.columnId}`,
        sheet: row.sheet,
        rowNo: row.rowNo,
        number: row.number,
        name: row.name,
        columnId: cell.columnId,
        qty: cell.qty,
        unitRaw: cell.unitRaw,
        unitName,
        condition: condition ?? null,
        conditionRaw: cell.conditionRaw,
        itemState: existing ? "existing" : "new",
        level,
        skipped,
        messages,
      });
    }
  }

  const importable = lines.filter((l) => !l.skipped && l.level !== "error");
  const itemNames = new Set(importable.map((l) => normalizeName(l.name)));
  const holders = new Set(
    importable.map((l) => mapping[l.columnId]).filter(Boolean).map((h) => holderKey(h as HolderChoice)),
  );
  return {
    lines,
    unknownUnits: [...unknown.values()],
    totals: {
      items: itemNames.size,
      newItems: [...itemNames].filter((n) => !byName.has(n)).length,
      holders: holders.size,
      lines: importable.length,
      errors: lines.filter((l) => l.level === "error").length,
      warnings: lines.filter((l) => l.level === "warning").length,
      totalMismatches: layout.rows.filter((r) => !r.totalOk).length,
    },
  };
}

export type OpeningPayload = {
  file_name: string;
  file_hash: string;
  as_of_date: string;
  units: { raw: string; target: string }[];
  new_units: { name: string; allow_decimal: boolean }[];
  holders: { key: string; kind: HolderChoice["kind"]; ref: string; project_id: string | null }[];
  lines: { holder_key: string; name: string; unit: string; qty: number; condition: Condition }[];
};

/** Lines with errors are skipped (the screen only allows this after the admin ticks "skip"). */
export function buildPayload(
  v: Validation,
  unknownUnits: UnknownUnit[],
  mapping: Record<string, HolderChoice | null>,
  decisions: Record<string, UnitDecision>,
  meta: { fileName: string; fileHash: string; date: string },
): OpeningPayload {
  const holders = new Map<string, OpeningPayload["holders"][number]>();
  const lines: OpeningPayload["lines"] = [];
  for (const l of v.lines) {
    if (l.skipped || l.level === "error" || !l.unitName || !l.condition) continue;
    const h = mapping[l.columnId]!;
    const key = holderKey(h);
    holders.set(key, { key, kind: h.kind, ref: h.ref, project_id: h.projectId });
    lines.push({ holder_key: key, name: l.name, unit: l.unitName, qty: l.qty, condition: l.condition });
  }
  const units: OpeningPayload["units"] = [];
  const newUnits: OpeningPayload["new_units"] = [];
  for (const u of unknownUnits) {
    const d = decisions[u.key];
    if (!d) continue;
    if (d.mode === "map") units.push({ raw: u.raw, target: d.target });
    else {
      newUnits.push({ name: d.name.trim(), allow_decimal: d.allowDecimal });
      if (d.name.trim() !== u.raw.trim()) units.push({ raw: u.raw, target: d.name.trim() });
    }
  }
  return {
    file_name: meta.fileName,
    file_hash: meta.fileHash,
    as_of_date: meta.date,
    units,
    new_units: newUnits,
    holders: [...holders.values()],
    lines,
  };
}

export { CONDITION_LABEL };
