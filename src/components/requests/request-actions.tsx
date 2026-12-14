"use client";

import { useState } from "react";
import { CheckCheck, PackageCheck, Undo2, XCircle } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { closeRequestAction, decideRequestAction, issueRequestAction } from "@/app/(app)/requests/actions";
import { selectClass, type PickOption } from "@/components/custody/line-picker";
import { SendSheet } from "@/components/custody/send-form";
import type { Receiver } from "@/lib/data/transfers";
import { COLOR_UI } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";

export type RequestFlags = {
  canDecide: boolean;
  canIssue: boolean;
  canWork: boolean;
  warehouses: { id: string; label: string }[];
  aptHolder: string | null;
  returnOptions: PickOption[];
  receivers: Receiver[];
  status: string;
};

/** The buttons of a request, by status. The database re-checks everything (decide_request, issue_request, close_request). */
export function RequestActions({ id, flags }: { id: string; flags: RequestFlags }) {
  const [pending, run] = useAction();
  const [reject, setReject] = useState(false);
  const [note, setNote] = useState("");
  const [wh, setWh] = useState(flags.warehouses[0]?.id ?? "");
  const [ret, setRet] = useState(false);
  const [closing, setClosing] = useState(false);

  return (
    <div className="space-y-3">
      {flags.status === "pending_approval" && flags.canDecide && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="success" disabled={pending} onClick={() => run(() => decideRequestAction(id, true, ""), "تم اعتماد الطلب ✓")}>
            <CheckCheck className="size-5" />
            موافقة
          </Button>
          <Button variant="danger" disabled={pending} onClick={() => setReject(true)}>
            <XCircle className="size-5" />
            رفض
          </Button>
        </div>
      )}
      {flags.status === "approved" && flags.canIssue && (
        <div className="space-y-2 rounded-lg border p-3">
          {flags.warehouses.length > 1 && (
            <select className={selectClass} value={wh} onChange={(e) => setWh(e.target.value)} aria-label="المستودع">
              {flags.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
          )}
          <Button variant="success" className="w-full" disabled={pending || !wh} onClick={() => run(() => issueRequestAction(id, wh), (d) => `تم التسليم ${d?.docNo ?? ""} — بانتظار تأكيد المستلم.`)}>
            <PackageCheck className="size-5" />
            تسليم الطلب
          </Button>
        </div>
      )}
      {(flags.status === "issued" || flags.status === "in_use") && flags.canWork && (
        <div className="grid gap-2 sm:grid-cols-2">
          {flags.status === "in_use" && flags.aptHolder && flags.returnOptions.length > 0 && (
            <Button variant="outline" onClick={() => setRet(true)}>
              <Undo2 className="size-5" />
              إرجاع فائض للمستودع
            </Button>
          )}
          {flags.status === "in_use" && (
            <Button variant="success" disabled={pending} onClick={() => setClosing(true)}>
              <CheckCheck className="size-5" />
              إغلاق الطلب وحساب الاستهلاك
            </Button>
          )}
        </div>
      )}

      <FormSheet open={reject} onOpenChange={setReject} title="رفض الطلب" description="يصل السبب لصاحب الطلب." submitLabel="تأكيد الرفض" pending={pending} onSubmit={() => run(() => decideRequestAction(id, false, note), "تم رفض الطلب.", () => setReject(false))}>
        <Field label="سبب الرفض" required>
          <Textarea rows={3} aria-label="سبب الرفض" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </FormSheet>

      {flags.aptHolder && ret && (
        <SendSheet open={ret} onOpenChange={setRet} mode="return" fromHolder={flags.aptHolder} options={flags.returnOptions} receivers={flags.receivers} request={id} />
      )}

      <ConfirmDialog
        open={closing}
        onOpenChange={setClosing}
        tone="success"
        title="إغلاق الطلب؟"
        description="يُحسب الاستهلاك النهائي = المستلم − المرتجع السليم، ويُحسب ما بقي في الشقة مستهلكاً. تأكد أنك أرجعت الفائض أولاً."
        confirmLabel="إغلاق وحساب"
        pending={pending}
        onConfirm={() =>
          run(
            () => closeRequestAction(id),
            (d) => `تم إغلاق الطلب — ${d ? COLOR_UI[d.color].label : ""}${d?.outlier ? " · يختلف عن الشقق المتطابقة" : ""}`,
            () => setClosing(false),
          )
        }
      />
    </div>
  );
}

