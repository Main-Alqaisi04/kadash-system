/**
 * Text normalization shared by every import. Mirrors public.normalize_name() in SQL:
 * Arabic-Indic digits → 0-9, tatweel removed, trimmed, single spaces, lower case.
 */
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function normalizeName(v: unknown): string {
  return String(v ?? "")
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/ـ/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/** Display text: trimmed, single spaces. */
export function cleanText(v: unknown): string {
  return String(v ?? "").trim().replace(/\s+/g, " ");
}

/** Cells like "", "-", "—" mean "nothing". */
export function isBlank(v: unknown): boolean {
  const s = cleanText(v);
  return s === "" || /^[-–—.]+$/.test(s);
}

/** A quantity cell → number (0 for blank). NaN when it is text that is not a number. */
export function parseQty(v: unknown): number {
  if (typeof v === "number") return v;
  if (isBlank(v)) return 0;
  const s = normalizeName(v).replace(/,/g, "");
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

export type Condition = "new" | "used" | "damaged" | "lost";

export const CONDITION_LABEL: Record<Condition, string> = {
  new: "جديد",
  used: "مستعمل",
  damaged: "تالف",
  lost: "مفقود",
};

const CONDITION_WORDS: [RegExp, Condition][] = [
  [/^جديد[ةه]?$/, "new"],
  [/^(مستعمل[ةه]?|مستخدم[ةه]?)$/, "used"],
  [/^تالف[ةه]?$/, "damaged"],
  [/^مفقود[ةه]?$/, "lost"],
];

/** "جديد" / " جديد" / "مستعمل" → condition; blank → null; anything else → undefined (unknown). */
export function parseCondition(v: unknown): Condition | null | undefined {
  if (isBlank(v)) return null;
  const s = normalizeName(v);
  for (const [re, c] of CONDITION_WORDS) if (re.test(s)) return c;
  return undefined;
}

/** Excel serial date or text → "YYYY-MM-DD", or null. */
export function parseDate(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : /^\d{4,6}(\.\d+)?$/.test(String(v).trim()) ? Number(v) : NaN;
  if (!Number.isNaN(n) && n > 20000 && n < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = normalizeName(v);
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}
