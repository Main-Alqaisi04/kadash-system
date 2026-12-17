import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ExportMenu } from "@/components/common/export-menu";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { getBranding } from "@/lib/branding";
import { listUsers } from "@/lib/data/admin";
import { getClearance } from "@/lib/data/clearance";
import { formatDate, formatNumber } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "ورقة براءة الذمة" };

/** The printable clearance sheet: what the person holds today, with places to sign. */
export default async function ClearanceSheet({ params }: PageProps<"/users/[id]/clearance">) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [users, data, brand] = await Promise.all([listUsers(), getClearance(id), getBranding()]);
  const user = users.find((u) => u.id === id);
  if (!user) notFound();
  const clear = data.holdings.length === 0 && data.pending.length === 0;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <style>{`@media print{body *{visibility:hidden}.clr-sheet,.clr-sheet *{visibility:visible}.clr-sheet{position:absolute;inset:0;border:none;box-shadow:none;padding:0}.no-print{display:none!important}@page{size:A4;margin:14mm}}`}</style>
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link href={`/users/${id}?tab=clearance`} className="inline-flex h-10 items-center gap-1 text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4 rotate-180" />
          ملف المستخدم
        </Link>
        <div className="flex gap-2">
          <ExportMenu section="clearance" extra={{ user: id }} />
          <PrintButton />
        </div>
      </div>
      <article className="clr-sheet space-y-4 rounded-lg border bg-card p-6 shadow-card">
        <header className="space-y-1 text-center">
          <p className="text-lg font-bold">{brand.name}</p>
          <h1 className="text-2xl font-bold">براءة ذمة</h1>
          <p className="text-muted-foreground">بتاريخ {formatDate(new Date())}</p>
        </header>
        <dl className="grid grid-cols-2 gap-2 rounded-md border p-3">
          <div><dt className="text-sm text-muted-foreground">الموظف</dt><dd className="font-bold">{user.fullName}</dd></div>
          <div><dt className="text-sm text-muted-foreground">الدور</dt><dd className="font-bold">{user.roleName}</dd></div>
        </dl>
        {clear ? (
          <p className="rounded-md border border-success/40 bg-success/10 p-3 text-center font-bold text-success">لا توجد عهدة على الموظف. ذمته خالية.</p>
        ) : (
          <table className="w-full text-start">
            <thead>
              <tr className="border-b text-sm text-muted-foreground">
                <th className="py-2 text-start font-medium">الرقم</th>
                <th className="py-2 text-start font-medium">المشروع</th>
                <th className="py-2 text-start font-medium">المادة</th>
                <th className="py-2 text-start font-medium">الحالة</th>
                <th className="py-2 text-start font-medium">الكمية</th>
              </tr>
            </thead>
            <tbody>
              {data.holdings.map((r, i) => (
                <tr key={`${r.holderId}-${r.itemId}-${r.condition}`} className="border-b">
                  <td className="py-1.5">{i + 1}</td>
                  <td className="py-1.5">{r.project ?? "—"}</td>
                  <td className="py-1.5">{r.item}</td>
                  <td className="py-1.5">{CONDITION_UI[r.condition].label}</td>
                  <td className="qty py-1.5 font-bold">{formatNumber(r.qty)} {r.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {data.pending.length > 0 && <p className="text-warning">تنبيه: عنده {data.pending.length} تسليم في الطريق لم يُؤكَّد بعد.</p>}
        <div className="grid grid-cols-2 gap-6 pt-10 text-center">
          <p className="border-t pt-2">توقيع الموظف</p>
          <p className="border-t pt-2">توقيع المسؤول</p>
        </div>
      </article>
      <Link href={`/users/${id}?tab=clearance`} className={buttonVariants({ variant: "outline", className: "no-print" })}>رجوع</Link>
    </div>
  );
}
