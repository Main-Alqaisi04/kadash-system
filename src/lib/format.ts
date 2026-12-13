/**
 * Formatting rules from DESIGN.md §2:
 * - Western digits 0-9 everywhere
 * - Dates: 12/12/2026, time: 4:30 م
 * - Relative time for recent events: "قبل 5 دقائق"
 */

const LOCALE = "ar-u-nu-latn";

const numberFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return numberFmt.format(n);
}

function toDate(d: Date | string | number): Date {
  return d instanceof Date ? d : new Date(d);
}

export function formatDate(d: Date | string | number): string {
  const x = toDate(d);
  const dd = String(x.getDate()).padStart(2, "0");
  const mm = String(x.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${x.getFullYear()}`;
}

export function formatTime(d: Date | string | number): string {
  const x = toDate(d);
  let h = x.getHours();
  const m = String(x.getMinutes()).padStart(2, "0");
  const suffix = h < 12 ? "ص" : "م";
  h = h % 12 || 12;
  return `${h}:${m} ${suffix}`;
}

export function formatDateTime(d: Date | string | number): string {
  return `${formatDate(d)} · ${formatTime(d)}`;
}

const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });

export function formatRelative(d: Date | string | number, now: Date = new Date()): string {
  const diffSec = Math.round((toDate(d).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 45) return "الآن";
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(diffSec / 86400), "day");
  return formatDate(d);
}
