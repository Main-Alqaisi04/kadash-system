"use client";

import Link from "next/link";
import { useState } from "react";
import { Printer, RefreshCw } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { rotateApartmentQrAction, setQrFormsAction } from "@/app/(app)/customers/actions";
import { ChipMulti } from "@/components/admin/chip-multi";
import { PORTAL_FORMS, type PortalForm } from "@/lib/portal-forms";
import { useAction } from "@/lib/use-action";

/** Top bar: print everything (or the one sheet shown), back to all. `back` is set when a single apartment is shown. */
export function PrintBar({ count, project, back, projectId, forms, all }: { count: number; project: string; back?: string; projectId: string; forms: PortalForm[]; all: boolean }) {
  const [sel, setSel] = useState<PortalForm[]>(forms);
  const [pending, run] = useAction();
  return (
    <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <p className="font-bold">{project}: {count} ملصق (صفحة A5 لكل شقة). الرابط دائم، اطبعه مرة واحدة.</p>
      <div className="flex flex-wrap gap-2">
        {back && <Link href={back} className={buttonVariants({ variant: "outline" })}>كل الشقق</Link>}
        <Button type="button" variant="success" onClick={() => window.print()}><Printer />{back ? "طباعة هذا الملصق" : "طباعة الكل"}</Button>
      </div>
      {all && (
        <div className="w-full space-y-2 border-t pt-3">
          <p className="font-medium">النماذج التي تفتحها ملصقات هذا المشروع</p>
          <ChipMulti label="النماذج" options={PORTAL_FORMS.map((f) => ({ id: f.key, label: f.label }))} value={sel} onChange={(v) => setSel(v as PortalForm[])} />
          <Button type="button" variant="outline" disabled={pending || sel.length === 0} onClick={() => run(() => setQrFormsAction(projectId, null, sel), "تم حفظ النماذج لكل ملصقات المشروع ✓ (الرموز المطبوعة تبقى نفسها)")}>حفظ لكل الشقق</Button>
        </div>
      )}
    </div>
  );
}

/** Under each sheet (not printed): print only this apartment, or replace a lost / leaked sticker with a NEW link (asks first). */
export function SheetTools({ projectId, apartmentId, number, single, forms }: { projectId: string; apartmentId: string; number: string; single: boolean; forms: PortalForm[] }) {
  const [ask, setAsk] = useState(false);
  const [sel, setSel] = useState<PortalForm[]>(forms);
  const [pending, run] = useAction();
  return (
    <div className="no-print mt-2 flex flex-wrap justify-center gap-2">
      {single && (
        <div className="w-full space-y-2">
          <ChipMulti label="النماذج" options={PORTAL_FORMS.map((f) => ({ id: f.key, label: f.label }))} value={sel} onChange={(v) => setSel(v as PortalForm[])} />
          <Button type="button" size="sm" variant="outline" disabled={pending || sel.length === 0} onClick={() => run(() => setQrFormsAction(projectId, apartmentId, sel), `تم حفظ نماذج الشقة ${number} ✓`)}>حفظ نماذج هذه الشقة</Button>
        </div>
      )}
      {!single && <Link href={`/projects/${projectId}/qr?only=${apartmentId}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Printer className="size-4" />طباعة الشقة {number} فقط</Link>}
      <Button type="button" size="sm" variant="outline" onClick={() => setAsk(true)}><RefreshCw className="size-4" />رمز جديد</Button>
      <ConfirmDialog open={ask} onOpenChange={setAsk} title={`رمز جديد للشقة ${number}؟`} description="يتوقف الرمز المطبوع القديم فوراً، وعليك طباعة الملصق الجديد." confirmLabel="إنشاء رمز جديد" pending={pending}
        onConfirm={() => { setAsk(false); run(() => rotateApartmentQrAction(projectId, apartmentId), `تم إنشاء رمز جديد للشقة ${number}`); }} />
    </div>
  );
}
