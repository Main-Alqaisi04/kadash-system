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

export const APP_TZ = "Asia/Amman";
/** the calendar day (YYYY-MM-DD) in Amman: "today" means the same day here, in the database and on any server clock */
export const ammanDay = (d: Date | string | number = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Amman" }).format(new Date(d));

const partsFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit", hour12: false,
});
function parts(d: Date | string | number) {
  const o: Record<string, string> = {};
  for (const p of partsFmt.formatToParts(toDate(d))) o[p.type] = p.value;
  return { dd: o.day, mm: o.month, yyyy: o.year, h: Number(o.hour) % 24, m: o.minute };
}

export function formatDate(d: Date | string | number): string {
  const p = parts(d);
  return `${p.dd}/${p.mm}/${p.yyyy}`;
}

export function formatTime(d: Date | string | number): string {
  const p = parts(d);
  const suffix = p.h < 12 ? "ص" : "م";
  return `${p.h % 12 || 12}:${p.m} ${suffix}`;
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
