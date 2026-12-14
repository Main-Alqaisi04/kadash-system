"use client";

import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadXlsx } from "@/lib/excel";

export function ExportBar({ rows, pdfHref }: { rows: (string | number | null)[][]; pdfHref: string }) {
  return (
    <>
      <Button variant="outline" onClick={() => downloadXlsx("history.xlsx", [{ name: "السجل", rows: [["النوع", "الرقم", "الوصف", "التفاصيل", "تاريخ الإغلاق", "تاريخ الأرشفة"], ...rows], widths: [16, 18, 22, 40, 14, 14] }])}>
        <Download className="size-5" /> Excel
      </Button>
      <a href={pdfHref} target="_blank" className="inline-flex h-12 items-center gap-2 rounded-md border px-4 font-medium hover:bg-muted md:h-10"><FileText className="size-5" /> PDF</a>
    </>
  );
}
