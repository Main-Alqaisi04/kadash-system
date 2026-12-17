"use client";

import { buildXlsx, XLSX_MIME, type SheetData } from "./xlsx-write";

export type { SheetData };

/** Browser download of an RTL workbook (see xlsx-write.ts). Loaded on demand so pages that never export stay light. */
export async function downloadXlsx(fileName: string, sheets: SheetData[]) {
  const url = URL.createObjectURL(new Blob([await buildXlsx(sheets)], { type: XLSX_MIME }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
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
