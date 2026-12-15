/** V3 0.3: Arabic-Indic (٠-٩) and Persian (۰-۹) digits are treated like 0-9 in every typed number. */
export function westernDigits(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/٬/g, "");
}

/** Typed text → number. Empty or not a number → NaN. */
export function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  const s = westernDigits(String(v ?? "")).replace(/,/g, ".").trim();
  return s === "" ? NaN : Number(s);
}
