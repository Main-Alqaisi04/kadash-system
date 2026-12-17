/**
 * Parser for the company's "إستلام عهدة" workbook (opening balances, decision 59).
 * Pure: takes plain cell grids (from SheetJS in the browser, or from a test script), no I/O.
 * It finds headers by their text, not by fixed column letters, so a moved column still parses.
 *
 * Layout, per sheet:
 *   "مسؤول العهدة: <holder type>"  …  "التاريخ:" <date>
 *   one label per block: "<project> / <person(s)>" or "<warehouse>"
 *   header: الرقم | الوصف | (الكمية | الوحدة | الحالة) × blocks | المجموع
 *   one row per item
 */
import { cleanText, isBlank, normalizeName, parseDate, parseQty } from "./normalize";

export type Grid = { name: string; rows: unknown[][] };

export type HolderType = "project_manager" | "engineer" | "site_supervisor" | "contractor" | "guard" | "warehouse";

export const HOLDER_TYPE_LABEL: Record<HolderType, string> = {
  project_manager: "مدير مشروع",
  engineer: "مهندس/مشرف",
  site_supervisor: "مراقب مشروع",
  contractor: "مقاول",
  guard: "حارس",
  warehouse: "مستودع",
};

export type LayoutColumn = {
  id: string;
  sheet: string;
  sheetIndex: number;
  holderType: HolderType;
  /** the block label exactly as written */
  label: string;
  projectName: string | null;
  persons: string[];
};

export type LayoutCell = { columnId: string; qty: number; unitRaw: string; conditionRaw: string };

export type LayoutRow = {
  sheet: string;
  sheetIndex: number;
  /** row number as Excel shows it */
  rowNo: number;
  number: string;
  name: string;
  cells: LayoutCell[];
  total: number | null;
  totalOk: boolean;
};

export type ParsedLayout = {
  date: string | null;
  columns: LayoutColumn[];
  rows: LayoutRow[];
  /** sheet-level problems (a sheet that does not follow the layout) */
  problems: string[];
};

const eq = (v: unknown, ...words: string[]) => words.includes(normalizeName(v).replace(/ه$/, "ة"));

function sheetHolderType(text: string): HolderType | null {
  const s = normalizeName(text);
  if (s.includes("مهندس")) return "engineer";
  if (s.includes("مراقب")) return "site_supervisor";
  if (s.includes("مقاول")) return "contractor";
  if (s.includes("حارس")) return "guard";
  if (s.includes("مدير") || s.includes("مشروع")) return "project_manager";
  return null;
}

/** "بركة 24 / م. فلان و م. فلان" → project + persons. Labels with "مستودع" are warehouses. */
export function parseLabel(label: string): { warehouse: boolean; projectName: string | null; persons: string[] } {
  const text = cleanText(label);
  if (normalizeName(text).includes("مستودع")) return { warehouse: true, projectName: null, persons: [] };
  const [project, ...rest] = text.split("/").map((s) => s.trim());
  const persons = rest
    .join(" / ")
    .split(/\s+و\s*(?=\S)|،|,|\s&\s/)
    .map((s) => s.trim())
    .filter(Boolean);
  return { warehouse: false, projectName: project || null, persons };
}

export function parseCustodyWorkbook(grids: Grid[]): ParsedLayout {
  const out: ParsedLayout = { date: null, columns: [], rows: [], problems: [] };

  grids.forEach((g, sheetIndex) => {
    const rows = g.rows;
    let typeText = "";
    let headerAt = -1;
    for (let r = 0; r < Math.min(rows.length, 40); r++) {
      const row = rows[r] ?? [];
      for (let c = 0; c < row.length; c++) {
        const s = normalizeName(row[c]);
        if (!typeText && s.startsWith("مسؤول العهدة")) typeText = cleanText(String(row[c]).split(/[:：]/).slice(1).join(":"));
        if (!out.date && s.startsWith("التاريخ")) {
          const inline = String(row[c]).split(/[:：]/)[1];
          const next = row.slice(c + 1).find((v) => !isBlank(v));
          out.date = parseDate(isBlank(inline) ? next : inline) ?? out.date;
        }
      }
      if (headerAt < 0 && row.some((v) => eq(v, "الوصف")) && row.some((v) => eq(v, "الكمية"))) headerAt = r;
    }
    if (headerAt < 0) {
      out.problems.push(`الورقة "${g.name}": لم يُعثر على صف العناوين (الوصف، الكمية).`);
      return;
    }
    const sheetType = sheetHolderType(typeText || g.name);
    if (!sheetType) out.problems.push(`الورقة "${g.name}": لم يُعرف نوع مسؤول العهدة.`);

    const header = rows[headerAt];
    const numCol = header.findIndex((v) => eq(v, "الرقم"));
    const descCol = header.findIndex((v) => eq(v, "الوصف"));
    const totalCol = header.findIndex((v) => eq(v, "المجموع"));

    type Block = { columnId: string; qty: number; unit: number; cond: number };
    const blocks: Block[] = [];
    header.forEach((v, c) => {
      if (!eq(v, "الكمية")) return;
      const near = (words: string[]) => {
        for (let k = c + 1; k <= c + 3; k++) if (eq(header[k], ...words)) return k;
        return -1;
      };
      const unit = near(["الوحدة"]);
      const cond = near(["الحالة"]);
      // label: the nearest non-empty cell in the rows above the header, around this block
      let label = "";
      for (let r = headerAt - 1; r >= Math.max(0, headerAt - 3) && !label; r--) {
        for (const k of [c, c + 1, c + 2, c - 1]) {
          const cell = rows[r]?.[k];
          if (!isBlank(cell)) {
            label = cleanText(cell);
            break;
          }
        }
      }
      const parsed = parseLabel(label);
      const columnId = `${sheetIndex}:${blocks.length}`;
      out.columns.push({
        id: columnId,
        sheet: g.name,
        sheetIndex,
        holderType: parsed.warehouse ? "warehouse" : (sheetType ?? "project_manager"),
        label: label || "بدون عنوان",
        projectName: parsed.projectName,
        persons: parsed.persons,
      });
      blocks.push({ columnId, qty: c, unit, cond });
    });

    for (let r = headerAt + 1; r < rows.length; r++) {
      const row = rows[r] ?? [];
      const name = cleanText(row[descCol]);
      if (!name) continue;
      const cells: LayoutCell[] = [];
      let sum = 0;
      for (const b of blocks) {
        const qty = parseQty(row[b.qty]);
        const unitRaw = b.unit >= 0 ? cleanText(row[b.unit]) : "";
        const conditionRaw = b.cond >= 0 ? cleanText(row[b.cond]) : "";
        if (!Number.isNaN(qty)) sum += qty;
        if (qty !== 0 || !isBlank(unitRaw)) cells.push({ columnId: b.columnId, qty, unitRaw, conditionRaw });
      }
      const total = totalCol >= 0 && !isBlank(row[totalCol]) ? parseQty(row[totalCol]) : null;
      out.rows.push({
        sheet: g.name,
        sheetIndex,
        rowNo: r + 1,
        number: cleanText(row[numCol]),
        name,
        cells,
        total: total !== null && Number.isNaN(total) ? null : total,
        totalOk: total === null || Number.isNaN(total) || Math.abs(total - sum) < 0.001,
      });
    }
  });
  return out;
}

// ---------------------------------------------------------------------------
// Column → holder matching (decision 63): role + project, then the name in the header, then manual.
// ---------------------------------------------------------------------------
export type HolderChoice = { kind: "user" | "party" | "warehouse"; ref: string; projectId: string | null };

export type Directory = {
  projects: { id: string; name: string }[];
  users: { id: string; fullName: string; roleKeys: string[]; projectIds: string[] }[];
  contractors: { id: string; name: string; projectId: string | null }[];
  warehouses: { id: string; name: string }[];
};

export function findProject(dir: Directory, name: string | null) {
  if (!name) return null;
  const k = normalizeName(name);
  return dir.projects.find((p) => normalizeName(p.name) === k) ?? null;
}

function nameMatches(fullName: string, person: string): boolean {
  const p = normalizeName(person).replace(/^(م|د|أ|ا)\s*\.\s*/, "").trim();
  if (p.length < 2) return false;
  const f = normalizeName(fullName);
  return f.includes(p) || p.split(" ").every((w) => f.includes(w));
}

export function autoMatch(col: LayoutColumn, dir: Directory): HolderChoice | null {
  if (col.holderType === "warehouse") {
    const k = normalizeName(col.label);
    const w = dir.warehouses.find((x) => normalizeName(x.name) === k) ?? (dir.warehouses.length === 1 ? dir.warehouses[0] : null);
    return w ? { kind: "warehouse", ref: w.id, projectId: null } : null;
  }
  const project = findProject(dir, col.projectName);
  if (!project) return null;
  if (col.holderType === "contractor") {
    const list = dir.contractors.filter((c) => c.projectId === project.id);
    const byName = col.persons.length ? list.filter((c) => col.persons.some((p) => nameMatches(c.name, p))) : [];
    const pick = byName.length === 1 ? byName[0] : list.length === 1 ? list[0] : null;
    return pick ? { kind: "party", ref: pick.id, projectId: project.id } : null;
  }
  const candidates = dir.users.filter((u) => u.roleKeys.includes(col.holderType) && u.projectIds.includes(project.id));
  if (candidates.length === 1) return { kind: "user", ref: candidates[0].id, projectId: project.id };
  const pool = candidates.length ? candidates : dir.users;
  const byName = pool.filter((u) => col.persons.some((p) => nameMatches(u.fullName, p)));
  if (byName.length >= 1 && (candidates.length > 0 || byName.length === 1)) {
    return { kind: "user", ref: byName[0].id, projectId: project.id };
  }
  return null;
}

export const holderKey = (h: HolderChoice) => `${h.kind}:${h.ref}:${h.projectId ?? ""}`;
