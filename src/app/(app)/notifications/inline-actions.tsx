"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { decideRequestAction } from "@/app/(app)/requests/actions";
import { respondFull } from "@/components/custody/respond-sheet";

export type InlineAct = { kind: "receive"; id: string } | { kind: "approve"; id: string };

/** R1B (64/66): the one-tap answer inside the notification card. The server re-checks the right; the card refreshes after. */
export function InlineActions({ act }: { act: InlineAct }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const done = () => router.refresh();

  if (act.kind === "receive")
    return (
      <Button variant="success" className="h-12 w-full" disabled={busy} onClick={async () => { setBusy(true); if (await respondFull(act.id, "")) done(); setBusy(false); }}>
        <CheckCheck />
        استلمت الكل
      </Button>
    );

  async function decide(approve: boolean) {
    setBusy(true);
    const res = await decideRequestAction(act.id, approve, reason);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(approve ? "تم اعتماد الطلب ✓" : "تم رفض الطلب");
    done();
  }
  return rejecting ? (
    <div className="space-y-2">
      <Input aria-label="سبب الرفض" placeholder="اكتب سبب الرفض" value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="danger" disabled={busy || !reason.trim()} onClick={() => decide(false)}>تأكيد الرفض</Button>
        <Button variant="outline" onClick={() => setRejecting(false)}>إلغاء</Button>
      </div>
    </div>
  ) : (
    <div className="grid grid-cols-2 gap-2">
      <Button variant="success" disabled={busy} onClick={() => decide(true)}><CheckCheck />موافقة</Button>
      <Button variant="danger" disabled={busy} onClick={() => setRejecting(true)}><XCircle />رفض</Button>
    </div>
  );
}
