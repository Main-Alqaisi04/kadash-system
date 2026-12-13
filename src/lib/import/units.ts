import { isBlank, normalizeName } from "./normalize";

export type UnitRow = { id: string; name: string; aliases: string[]; allow_decimal: boolean; active?: boolean };

/** Arabic spelling variants that should never split a unit: final ه/ة, hamza forms. */
function unitKey(v: unknown): string {
  return normalizeName(v).replace(/ه$/, "ة").replace(/[أإآ]/g, "ا");
}

/**
 * Resolve the unit written in a file to a known unit (by name or alias, decision 61).
 * Returns null for a blank cell, undefined for an unknown unit (needs review).
 */
export function resolveUnit(raw: unknown, units: UnitRow[]): UnitRow | null | undefined {
  if (isBlank(raw)) return null;
  const k = unitKey(raw);
  for (const u of units) {
    if (unitKey(u.name) === k) return u;
    if (u.aliases.some((a) => unitKey(a) === k)) return u;
  }
  return undefined;
}

/** The text key used to group the same unknown unit written slightly differently. */
export const unknownUnitKey = unitKey;
