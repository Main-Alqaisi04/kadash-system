/**
 * ONE writer for every Excel file (browser downloads and server routes): right-to-left sheet, Arabic columns from the
 * right, widths that fit the content, bold shaded header, frozen first row. (SheetJS community cannot write styles or
 * frozen panes, which is why exceljs is used for writing; SheetJS still reads the import files.)
 */
export type SheetData = { name: string; rows: (string | number | null)[][]; widths?: number[] };

export async function buildXlsx(sheets: SheetData[]): Promise<ArrayBuffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31), { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
    ws.addRows(s.rows);
    const cols = Math.max(0, ...s.rows.map((r) => r.length));
    for (let c = 1; c <= cols; c++) {
      const longest = Math.max(...s.rows.map((r) => String(r[c - 1] ?? "").length), 4);
      ws.getColumn(c).width = s.widths?.[c - 1] ?? Math.min(48, longest + 4);
    }
    const head = ws.getRow(1);
    head.font = { bold: true };
    head.alignment = { horizontal: "right", vertical: "middle" };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EFF9" } };
    ws.eachRow((row, n) => {
      if (n > 1) row.alignment = { horizontal: "right", vertical: "top", wrapText: true };
    });
  }
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
