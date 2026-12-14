"use client";

import { useState } from "react";
import { CheckCheck, XCircle } from "lucide-react";
import { decideCloseAction } from "@/app/(app)/team/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/lib/use-action";

/** اعتماد / رفض إغلاق عملية. الرفض يحتاج سبباً. */
export function CloseApprovalButtons({ id }: { id: string }) {
  const [pending, run] = useAction();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="success" disabled={pending} onClick={() => run(() => decideCloseAction(id, true, ""), "تم اعتماد الإغلاق ✓")}>
          <CheckCheck className="size-5" /> اعتماد الإغلاق
        </Button>
        <Button variant="danger" disabled={pending} onClick={() => setRejecting((v) => !v)}>
          <XCircle className="size-5" /> رفض
        </Button>
      </div>
      {rejecting && (
        <div className="space-y-2">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="سبب الرفض" aria-label="سبب الرفض" />
          <Button variant="danger" disabled={pending || !note.trim()} onClick={() => run(() => decideCloseAction(id, false, note), "تم رفض الإغلاق.")}>تأكيد الرفض</Button>
        </div>
      )}
    </div>
  );
}
