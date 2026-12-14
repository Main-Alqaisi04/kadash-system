"use client";

import { useState } from "react";
import { Download, FileText, Lock } from "lucide-react";
import { closeCycleAction } from "@/app/(app)/evaluations/actions";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { downloadXlsx } from "@/lib/excel";
import { useAction } from "@/lib/use-action";

/** Excel (built in the browser), PDF (server, same permissions) and closing the cycle. */
export function CycleTools({ cycleId, fileName, rows, open, canClose, canExport }: { cycleId: string; fileName: string; rows: (string | number | null)[][]; open: boolean; canClose: boolean; canExport: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, run] = useAction();
  return (
    <>
      {canExport && (
        <>
          <Button variant="outline" onClick={() => downloadXlsx(fileName, [{ name: "النتائج", rows, widths: [24, 24, 22, 12, 12, 12, 14, 14, 10] }])}>
            <Download className="size-5" />
            تصدير Excel
          </Button>
          <a href={`/api/pdf/evaluation?cycle=${cycleId}`} target="_blank" rel="noopener" className="inline-flex h-12 items-center gap-2 rounded-lg border bg-background px-4 font-medium hover:bg-muted">
            <FileText className="size-5" />
            تصدير PDF
          </a>
        </>
      )}
      {canClose && open && (
        <Button variant="outline" onClick={() => setConfirm(true)}>
          <Lock className="size-5" />
          إغلاق الدورة
        </Button>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="إغلاق الدورة؟"
        description="لن يستطيع أحد إرسال مراحل جديدة، وتُلغى المهام المفتوحة. ما أُرسل يبقى محفوظاً."
        confirmLabel="إغلاق"
        pending={pending}
        onConfirm={() => run(() => closeCycleAction(cycleId), "تم إغلاق الدورة ✓", () => setConfirm(false))}
      />
    </>
  );
}
