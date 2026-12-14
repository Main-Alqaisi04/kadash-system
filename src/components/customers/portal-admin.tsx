"use client";

import { useState } from "react";
import { Copy, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteCriterionAction, generatePortalLinkAction, saveCriterionAction } from "@/app/(app)/customers/actions";
import { selectClass } from "@/components/custody/line-picker";
import type { CriteriaRow } from "@/lib/data/customers";
import { useAction } from "@/lib/use-action";

/** Generate the one public link (the old one stops) and edit the rating points. */
export function PortalAdmin({ active, since, criteria }: { active: boolean; since: string | null; criteria: CriteriaRow[] }) {
  const [pending, run] = useAction();
  const [url, setUrl] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [edit, setEdit] = useState<{ id?: string; kind: "apartment" | "maintenance"; label: string; sort: string; active: boolean } | null>(null);
  const [del, setDel] = useState<CriteriaRow | null>(null);

  function generate() {
    run(() => generatePortalLinkAction(), "تم توليد رابط جديد، وتوقف القديم.", (d) => {
      setConfirm(false);
      if (d) setUrl(`${window.location.origin}/c/${d.token}`);
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border bg-card p-4">
        <h2 className="text-lg font-bold">الرابط العام</h2>
        <p className="mt-1 text-muted-foreground">رابط واحد نشط للزبائن بدون تسجيل دخول: تقييم الشقة وطلب الصيانة. توليد رابط جديد يوقف القديم فوراً.</p>
        <p className="mt-2">{active ? `الحالة: نشط${since ? ` منذ ${new Date(since).toLocaleDateString("ar")}` : ""}` : "الحالة: لا يوجد رابط. ولّد رابطاً."}</p>
        {url && (
          <div className="mt-3 space-y-2 rounded-md border border-success/40 bg-success/5 p-3">
            <p className="text-sm">انسخ الرابط الآن. لا يُعرض مرة ثانية (يُحفظ مشفراً)؛ إن فقدته ولّد رابطاً جديداً.</p>
            <p dir="ltr" className="break-all text-start font-mono text-sm" data-portal-url>
              {url}
            </p>
            <Button variant="outline" onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("تم النسخ ✓"))}>
              <Copy className="size-5" />
              نسخ الرابط
            </Button>
          </div>
        )}
        <div className="mt-3">
          <Button variant={active ? "outline" : "success"} onClick={() => (active ? setConfirm(true) : generate())} disabled={pending}>
            <RefreshCw className="size-5" />
            {active ? "توليد رابط جديد" : "توليد الرابط"}
          </Button>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">أنواع العطل والحد اليومي للإرسال من الإعدادات → الصيانة. التحقق الآلي (Turnstile) يعمل عند إضافة مفاتيحه في بيئة التشغيل.</p>
      </section>

      {(["apartment", "maintenance"] as const).map((kind) => (
        <section key={kind} className="rounded-lg border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-lg font-bold">{kind === "apartment" ? "نقاط تقييم الشقة" : "نقاط تقييم الصيانة"}</h2>
            <Button variant="outline" onClick={() => setEdit({ kind, label: "", sort: String(criteria.filter((c) => c.kind === kind).length + 1), active: true })}>
              <Plus className="size-5" />
              إضافة نقطة
            </Button>
          </div>
          <ul className="divide-y">
            {criteria.filter((c) => c.kind === kind).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <span className={c.active ? "" : "text-muted-foreground line-through"}>
                  {c.sort}. {c.label}
                </span>
                <span className="flex gap-2">
                  <Button variant="outline" aria-label={`تعديل ${c.label}`} onClick={() => setEdit({ id: c.id, kind: c.kind, label: c.label, sort: String(c.sort), active: c.active })}>
                    <Pencil className="size-5" />
                  </Button>
                  <Button variant="outline" aria-label={`حذف ${c.label}`} onClick={() => setDel(c)}>
                    <Trash2 className="size-5" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="توليد رابط جديد؟" description="يتوقف الرابط الحالي فوراً، ويجب إرسال الرابط الجديد للزبائن." confirmLabel="توليد رابط جديد" pending={pending} onConfirm={generate} />
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title={`حذف «${del?.label ?? ""}»؟`} description="لا تتأثر التقييمات السابقة." confirmLabel="حذف النقطة" pending={pending} onConfirm={() => run(() => deleteCriterionAction(del!.id), "تم الحذف.", () => setDel(null))} />
      {edit && (
        <FormSheet open onOpenChange={(o) => !o && setEdit(null)} title={edit.id ? "تعديل نقطة" : "نقطة تقييم جديدة"} pending={pending} submitLabel="حفظ" onSubmit={() => run(() => saveCriterionAction({ id: edit.id, kind: edit.kind, label: edit.label, sort: Number(edit.sort) || 0, active: edit.active }), "تم الحفظ ✓", () => setEdit(null))}>
          <Field label="النص" required>
            <Input aria-label="نص النقطة" value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} />
          </Field>
          <Field label="الترتيب">
            <Input type="number" aria-label="الترتيب" value={edit.sort} onChange={(e) => setEdit({ ...edit, sort: e.target.value })} />
          </Field>
          <Field label="الحالة">
            <select className={selectClass} aria-label="الحالة" value={edit.active ? "1" : "0"} onChange={(e) => setEdit({ ...edit, active: e.target.value === "1" })}>
              <option value="1">ظاهرة للزبائن</option>
              <option value="0">مخفية</option>
            </select>
          </Field>
        </FormSheet>
      )}
    </div>
  );
}
