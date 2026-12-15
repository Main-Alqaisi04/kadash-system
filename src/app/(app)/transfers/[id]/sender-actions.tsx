"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { cancelTransferAction, reverseTransferAction } from "@/app/(app)/custody/actions";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";

/** The sender cancels while the transfer is بالطريق; a confirmed one sent to the wrong person is reversed with a reason. */
export function SenderActions({ id, docNo, canCancel, canReverse }: { id: string; docNo: string; canCancel: boolean; canReverse: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<null | "cancel" | "reverse">(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      {canCancel && (
        <Button size="block" variant="outline" className="border-danger/50 text-danger" onClick={() => setOpen("cancel")}>
          <Ban />
          إلغاء التسليم
        </Button>
      )}
      {canReverse && (
        <Button size="block" variant="outline" onClick={() => setOpen("reverse")}>
          <Undo2 />
          عكس العملية (أُرسلت للشخص الخطأ)
        </Button>
      )}
      <ConfirmDialog open={open === "cancel"} onOpenChange={(o) => !o && setOpen(null)} title={`إلغاء التسليم ${docNo}؟`} description="يعود كل شيء كما كان ويُبلَّغ المستلم." confirmLabel="إلغاء التسليم" pending={pending}
        onConfirm={() => start(async () => { const r = await cancelTransferAction(id); if (!r.ok) return void toast.error(r.error); toast.success("تم إلغاء التسليم ✓"); setOpen(null); router.refresh(); })} />
      <ConfirmDialog open={open === "reverse"} onOpenChange={(o) => !o && setOpen(null)} title={`عكس العملية ${docNo}؟`} description="تعود المواد إلى عهدتك بحركة جديدة، ويبقى الأصل في السجل." confirmLabel="عكس العملية" reason={{ label: "سبب العكس" }} pending={pending}
        onConfirm={(reason) => start(async () => { const r = await reverseTransferAction(id, reason); if (!r.ok) return void toast.error(r.error); toast.success("تم عكس العملية ✓"); setOpen(null); router.refresh(); })} />
    </div>
  );
}
