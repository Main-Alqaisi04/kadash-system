"use client";

/**
 * Excel in the browser with SheetJS. Loaded on demand so pages that never touch Excel stay light.
 * Sheets are written right-to-left.
 */
export type SheetData = { name: string; rows: (string | number | null)[][]; widths?: number[] };

export async function downloadXlsx(fileName: string, sheets: SheetData[]) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    if (s.widths) ws["!cols"] = s.widths.map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(wb, fileName, { compression: true });
}

/** Every sheet as a grid of raw cell values (numbers stay numbers, dates stay Excel serials). */
export async function readGrids(buf: ArrayBuffer): Promise<{ name: string; rows: unknown[][] }[]> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buf, { type: "array" });
  return wb.SheetNames.map((name) => ({
    name,
    rows: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true }),
  }));
}

export async function sha256(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const XLSX_ACCEPT = ".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel";
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
