"use client";

import { useMemo, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { FormSheet } from "@/components/common/form-sheet";
import { PreviewTable, type PreviewRow } from "@/components/import/preview-table";
import { Button } from "@/components/ui/button";
import type { ItemRow, UnitFull } from "@/lib/data/items";
import { downloadXlsx, MAX_FILE_BYTES, readGrids, XLSX_ACCEPT } from "@/lib/excel";
import { cleanText, normalizeName } from "@/lib/import/normalize";
import { resolveUnit } from "@/lib/import/units";
import { ITEM_CLASS_UI, type ItemClass } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { importItemsAction, type ImportItemRow } from "./actions";

const HEADERS = ["الاسم", "النوع", "الفئة", "الوحدة", "الشكل", "المقاس", "ملاحظات"];

/** Our own clean template (not the company's custody layout). */
export function downloadTemplate(units: UnitFull[]) {
  downloadXlsx("قالب-المواد.xlsx", [
    {
      name: "المواد",
      widths: [36, 12, 16, 10, 12, 12, 24],
      rows: [HEADERS, ["إسمنت أبيض", "مستهلكة", "بناء", "حبة", "كيس", "50 كغم", ""]],
    },
    {
      name: "تعليمات",
      widths: [22, 60],
      rows: [
        ["العمود", "القيم المقبولة"],
        ["الاسم", "إلزامي. المادة الموجودة بنفس الاسم لا تتكرر ولا تُعدَّل."],
        ["النوع", "مستهلكة، أصل، عدة"],
        ["الوحدة", units.filter((u) => u.active).map((u) => u.name).join("، ")],
        ["الباقي", "اختياري"],
      ],
    },
  ]);
}

const CLASS_BY_LABEL: Record<string, ItemClass> = {
  مستهلكة: "consumable",
  مستهلك: "consumable",
  أصل: "asset",
  اصل: "asset",
  أصول: "asset",
  عدة: "tool",
  عده: "tool",
};

type Parsed = { rowNo: number; row: ImportItemRow; level: PreviewRow["level"]; messages: string[] };

export function ItemsImport({ units, items, onClose }: { units: UnitFull[]; items: ItemRow[]; onClose: () => void }) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<Parsed[] | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [pending, run] = useAction();
  const existing = useMemo(() => new Set(items.map((i) => i.normalizedName)), [items]);

  async function onFile(f: File | undefined) {
    setParsed(null);
    setFileError(null);
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) return setFileError("الملف أكبر من 10 ميغابايت.");
    setFileName(f.name);
    try {
      const grids = await readGrids(await f.arrayBuffer());
      const g = grids[0];
      const headerAt = g.rows.findIndex((r) => r?.some((c) => normalizeName(c) === "الاسم"));
      if (headerAt < 0) return setFileError("لم يُعثر على عمود \"الاسم\". استخدم القالب من زر تنزيل القالب.");
      const header = g.rows[headerAt].map((c) => normalizeName(c));
      const col = (h: string) => header.indexOf(normalizeName(h));
      const seen = new Set<string>();
      const out: Parsed[] = [];
      for (let r = headerAt + 1; r < g.rows.length; r++) {
        const raw = g.rows[r] ?? [];
        const get = (h: string) => (col(h) >= 0 ? cleanText(raw[col(h)]) : "");
        const name = get("الاسم");
        if (!name) continue;
        const messages: string[] = [];
        let level: PreviewRow["level"] = "new";
        const clsLabel = get("النوع");
        const cls = CLASS_BY_LABEL[clsLabel] ?? (clsLabel ? undefined : "consumable");
        const unit = resolveUnit(get("الوحدة"), units);
        if (!cls) {
          messages.push(`نوع غير معروف: "${clsLabel}"`);
          level = "error";
        }
        if (!unit) {
          messages.push(unit === null ? "الوحدة فارغة" : `وحدة غير معروفة: "${get("الوحدة")}" (أضفها من تبويب الوحدات)`);
          level = "error";
        }
        const key = normalizeName(name);
        if (level !== "error" && existing.has(key)) {
          level = "ok";
          messages.push("موجودة من قبل: تُتجاهل");
        } else if (level !== "error" && seen.has(key)) {
          level = "warning";
          messages.push("مكررة في الملف: تُستورد مرة واحدة");
        }
        if (!clsLabel && cls) messages.push("النوع فارغ: مستهلكة");
        seen.add(key);
        out.push({
          rowNo: r + 1,
          level,
          messages,
          row: {
            name,
            itemClass: cls ?? "consumable",
            category: get("الفئة"),
            unit: unit?.name ?? "",
            shape: get("الشكل"),
            size: get("المقاس"),
            notes: get("ملاحظات"),
          },
        });
      }
      if (!out.length) return setFileError("الملف لا يحتوي صفوفاً.");
      setParsed(out);
    } catch {
      setFileError("تعذرت قراءة الملف. تأكد أنه ملف Excel صالح.");
    }
  }

  const errors = parsed?.filter((p) => p.level === "error").length ?? 0;
  const toCreate = parsed?.filter((p) => p.level === "new").length ?? 0;

  return (
    <FormSheet
      open
      wide
      onOpenChange={(o) => !o && onClose()}
      title="استيراد مواد من Excel"
      description="معاينة أولاً: الأخطاء بالأحمر. لا يُحفظ شيء قبل التأكيد."
      footer={
        parsed && (
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Button
              variant="success"
              disabled={pending || errors > 0 || toCreate === 0}
              onClick={() =>
                run(
                  () => importItemsAction(parsed.filter((p) => p.level === "new" || p.level === "warning").map((p) => p.row)),
                  (d) => `تم إنشاء ${d?.created ?? 0} مادة${d?.skipped ? `، وتُجوهل ${d.skipped}` : ""}`,
                  onClose,
                )
              }
            >
              {pending ? "جارٍ الاستيراد…" : errors ? `صحّح ${errors} أخطاء أولاً` : `تأكيد الاستيراد (${toCreate} مادة)`}
            </Button>
            <Button variant="secondary" onClick={onClose} disabled={pending}>
              إلغاء
            </Button>
          </div>
        )
      }
    >
      <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-4 text-center hover:bg-muted/50">
        <FileSpreadsheet className="size-8 text-muted-foreground" />
        <span className="font-medium">{fileName ?? "اختيار ملف Excel"}</span>
        <span className="text-sm text-muted-foreground">بنفس أعمدة القالب: {HEADERS.join("، ")}</span>
        <input type="file" accept={XLSX_ACCEPT} className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {fileError && (
        <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 p-3 text-danger">
          {fileError}
        </p>
      )}
      {parsed && (
        <PreviewTable
          columns={["الصف", "الاسم", "النوع", "الوحدة", "الفئة"]}
          labels={{ ok: "موجودة" }}
          rows={parsed.map((p) => ({
            key: String(p.rowNo),
            level: p.level,
            messages: p.messages,
            cells: [p.rowNo, p.row.name, ITEM_CLASS_UI[p.row.itemClass].label, p.row.unit || "—", p.row.category || "—"],
          }))}
        />
      )}
    </FormSheet>
  );
}
