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
  const s = westernDigits(String(v ?? "")).trim();
  if (s === "") return NaN;
  // "1,500" is fifteen hundred; "1,5" is one and a half. A comma is a decimal point only when it is the single separator and
  // is followed by one or two digits (no dot); otherwise it is a thousands separator. Ambiguous text stays NaN.
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ""));
  if (/^\d+,\d{1,2}$/.test(s)) return Number(s.replace(",", "."));
  return Number(s.replace(/,/g, "."));
}
