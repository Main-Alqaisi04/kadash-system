/** Arabic-tolerant search used by every picker (no search server): أ/إ/آ→ا, ة→ه, ى→ي, no diacritics/tatweel, one space. */
export function normalizeAr(s: string): string {
  return s
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** true when a and b differ by at most one insert / delete / substitute */
function withinOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (i === a.length || i === b.length) return Math.abs(a.length - b.length) <= 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** every word the user typed must appear in the name (or be one typo away from a word of it) */
export function matchesQuery(name: string, query: string): boolean {
  const q = normalizeAr(query);
  if (!q) return true;
  const n = normalizeAr(name);
  if (n.includes(q)) return true;
  const words = n.split(" ");
  return q.split(" ").every((t) => n.includes(t) || (t.length >= 4 && words.some((w) => withinOne(w.slice(0, t.length + 1), t) || withinOne(w, t))));
}
